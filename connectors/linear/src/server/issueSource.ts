import {
  assignedHref,
  type Issue,
  type IssueComment,
  type IssuePatch,
  type IssueSource,
  type IssueTarget,
  isOpen,
  type Linked,
  type Priority,
  type StateType,
} from "@daive/plugin-issues/contract"
import type { Account } from "@daive/sdk/plugin"
import { Failure } from "@daive/sdk/plugin"
import { allPages, keptAWhile } from "@daive/sdk/server"
import { Effect, Schema, type Stream } from "effect"
import { LinearMessages } from "../shared/messages.ts"
import type { Ask } from "./api.ts"

const SOURCE = "linear"
/** Linear counts what a query may cost: 50 whole issues are well under. */
const PAGE = 50
/** Past that many issues, the oldest are left out. */
const MAX_PAGES = 10

const FIELDS = `id identifier title url description priority createdAt updatedAt estimate dueDate
  state { id name type } team { key } assignee { id displayName avatarUrl }
  labels(first: 10) { nodes { name } } cycle { number name } project { name url status { type } }
  projectMilestone { name status } attachments(first: 25) { nodes { url } }`

const NEXT = "pageInfo { hasNextPage endCursor }"
const PageOf = <S extends Schema.Top>(node: S) =>
  Schema.Struct({
    nodes: Schema.Array(node),
    pageInfo: Schema.Struct({
      hasNextPage: Schema.Boolean,
      endCursor: Schema.NullOr(Schema.String),
    }),
  })

const LINKED = "id identifier title url state { type }"

const State = Schema.Struct({ id: Schema.String, name: Schema.String, type: Schema.String })
const Named = Schema.Struct({ name: Schema.String })

const Node = Schema.Struct({
  id: Schema.String,
  identifier: Schema.String,
  title: Schema.String,
  url: Schema.String,
  description: Schema.NullOr(Schema.String),
  priority: Schema.Number,
  createdAt: Schema.String,
  updatedAt: Schema.String,
  estimate: Schema.NullOr(Schema.Number),
  dueDate: Schema.NullOr(Schema.String),
  state: State,
  team: Schema.Struct({ key: Schema.String }),
  assignee: Schema.NullOr(
    Schema.Struct({
      id: Schema.String,
      displayName: Schema.String,
      avatarUrl: Schema.NullOr(Schema.String),
    }),
  ),
  labels: Schema.Struct({ nodes: Schema.Array(Named) }),
  cycle: Schema.NullOr(
    Schema.Struct({ number: Schema.Number, name: Schema.NullOr(Schema.String) }),
  ),
  project: Schema.NullOr(
    Schema.Struct({
      ...{ name: Schema.String, url: Schema.String },
      status: Schema.Struct({ type: Schema.String }),
    }),
  ),
  projectMilestone: Schema.NullOr(Schema.Struct({ name: Schema.String, status: Schema.String })),
  attachments: Schema.Struct({ nodes: Schema.Array(Schema.Struct({ url: Schema.String })) }),
})
type Node = typeof Node.Type

const Team = Schema.Struct({
  id: Schema.String,
  key: Schema.String,
  name: Schema.String,
  states: Schema.Struct({
    nodes: Schema.Array(Schema.Struct({ ...State.fields, position: Schema.Number })),
  }),
})
type Team = typeof Team.Type

/** Linear's types of state; one this does not know is open and not started. */
const TYPES: Readonly<Record<string, StateType>> = {
  triage: "backlog",
  backlog: "backlog",
  unstarted: "todo",
  started: "started",
  completed: "done",
  canceled: "canceled",
  duplicate: "canceled",
}
const typeOf = (type: string): StateType => TYPES[type] ?? "backlog"

const priorityOf = (priority: number): Priority =>
  priority === 1 || priority === 2 || priority === 3 || priority === 4 ? priority : 0

const extrasOf = ({
  cycle,
  project,
  projectMilestone,
  estimate,
  dueDate,
}: Node): Issue["extras"] => [
  ...(cycle === null
    ? []
    : [{ label: LinearMessages.text("cycle"), value: cycle.name ?? `${cycle.number}`, url: null }]),
  ...(project === null
    ? []
    : [{ label: LinearMessages.text("project"), value: project.name, url: project.url }]),
  ...(projectMilestone === null
    ? []
    : [{ label: LinearMessages.text("milestone"), value: projectMilestone.name, url: null }]),
  ...(estimate === null
    ? []
    : [{ label: LinearMessages.text("estimate"), value: `${estimate}`, url: null }]),
  ...(dueDate === null ? [] : [{ label: LinearMessages.text("due"), value: dueDate, url: null }]),
]

const issueOf = (node: Node, me: string): Issue => ({
  id: `${SOURCE}:${node.id}`,
  source: SOURCE,
  target: `${SOURCE}:${node.team.key}`,
  key: node.identifier,
  title: node.title,
  body: node.description ?? "",
  state: { ...node.state, type: typeOf(node.state.type) },
  priority: priorityOf(node.priority),
  assignee:
    node.assignee === null
      ? null
      : { name: node.assignee.displayName, avatar: node.assignee.avatarUrl },
  mine: node.assignee?.id === me,
  labels: node.labels.nodes.map(({ name }) => name),
  ...(node.project === null ? {} : { project: node.project.name }),
  ...(node.projectMilestone === null ? {} : { milestone: node.projectMilestone.name }),
  closed: [
    ...(["completed", "canceled"].includes(node.project?.status.type ?? "")
      ? (["project"] as const)
      : []),
    ...(node.projectMilestone?.status === "done" ? (["milestone"] as const) : []),
  ],
  pullRequests: node.attachments.nodes.flatMap(({ url }) => PULL.exec(url)?.[1] ?? []),
  url: node.url,
  createdAt: Date.parse(node.createdAt),
  updatedAt: Date.parse(node.updatedAt),
  extras: extrasOf(node),
})

const User = Schema.Struct({
  ...{ displayName: Schema.String, name: Schema.String },
  ...{ active: Schema.Boolean, app: Schema.Boolean },
})

/** Everyone of the workspace, as its issues call them. */
export const peopleOf = (ask: Ask) =>
  Effect.map(
    allPages((after) =>
      Effect.map(
        ask(
          "Users",
          `query Users($after: String) { users(first: 250, after: $after) {
            nodes { displayName name active app } ${NEXT} } }`,
          { after },
          Schema.Struct({ users: PageOf(User) }),
        ),
        ({ users }) => users,
      ),
    ),
    (users) =>
      users
        .filter(({ active, app }) => active && !app)
        .map(({ displayName: id, name }) => ({ id, name, href: assignedHref(id) })),
  )

/** The id of something in Linear, without the name of the source. */
const own = (id: string) => id.slice(SOURCE.length + 1)

/** The issues of Linear, as `account` sees and changes them. */
export const makeIssueSource = Effect.fn("makeIssueSource")(function* ({
  ask,
  account,
  settings,
  changes,
}: {
  readonly ask: Ask
  readonly account: Account
  readonly settings: Effect.Effect<{
    /** Keys of teams; all of mine when empty. */
    readonly teams: ReadonlyArray<string>
    /** How many days what is over stays. */
    readonly overDays: number
    /** In minutes. */
    readonly every: number
  }>
  /** When to read again. */
  readonly changes: Stream.Stream<unknown>
}) {
  // States and teams hardly ever change: every page of an issue does not ask for them again.
  const allTeams = yield* keptAWhile(
    Effect.map(
      ask(
        "Teams",
        `query Teams { viewer { teams(first: 50) { nodes { id key name
          states(first: 50) { nodes { id name type position } } } } } }`,
        {},
        Schema.Struct({
          viewer: Schema.Struct({ teams: Schema.Struct({ nodes: Schema.Array(Team) }) }),
        }),
      ),
      ({ viewer }) => viewer.teams.nodes,
    ),
  )
  const teams = Effect.gen(function* () {
    const keys = (yield* settings).teams.map((key) => key.toUpperCase())
    const all = yield* allTeams
    const missing = keys.find((key) => !all.some((team) => team.key === key))
    if (missing !== undefined) return yield* Failure.of(`I am in no Linear team "${missing}".`)
    return keys.length === 0 ? all : all.filter(({ key }) => keys.includes(key))
  })

  const inputOf = ({ title, body, state, priority, mine }: IssuePatch) => ({
    ...(title === undefined ? {} : { title }),
    ...(body === undefined ? {} : { description: body }),
    ...(state === undefined ? {} : { stateId: state }),
    ...(priority === undefined ? {} : { priority }),
    ...(mine === undefined ? {} : { assigneeId: mine ? account.id : null }),
  })
  const Written = Schema.Struct({ issue: Schema.NullOr(Node) })
  const written = ({ issue }: typeof Written.Type) =>
    issue === null
      ? Effect.fail(Failure.of("Linear did not keep the change."))
      : Effect.succeed(issueOf(issue, account.id))

  const source: IssueSource = {
    id: SOURCE,
    name: LinearMessages.text("linear"),
    changes,
    every: Effect.map(settings, ({ every }) => `${every} minutes` as const),
    list: Effect.gen(function* () {
      const keys = (yield* teams).map(({ key }) => key)
      const { overDays } = yield* settings
      const filter = {
        team: { key: { in: keys } },
        or: [
          { state: { type: { nin: ["completed", "canceled", "duplicate"] } } },
          { updatedAt: { gt: `-P${overDays}D` } },
        ],
      }
      const nodes = yield* allPages(
        (after) =>
          Effect.map(
            ask(
              "Issues",
              `query Issues($filter: IssueFilter, $after: String) {
                issues(filter: $filter, first: ${PAGE}, after: $after, orderBy: updatedAt) {
                  nodes { ${FIELDS} } ${NEXT} } }`,
              { filter, after },
              Schema.Struct({ issues: PageOf(Node) }),
            ),
            ({ issues }) => issues,
          ),
        MAX_PAGES,
      )
      return nodes.map((node) => issueOf(node, account.id))
    }),
    targets: Effect.map(teams, (all) => all.map(targetOf)),
    comments: (issue) =>
      Effect.map(
        ask(
          "Comments",
          `query Comments($id: String!) { issue(id: $id) { comments(last: 50) {
            nodes { id body createdAt user { displayName } botActor { name } } } } }`,
          { id: own(issue.id) },
          Comments,
        ),
        ({ issue: { comments } }) =>
          comments.nodes
            .map(
              ({ id, body, createdAt, user, botActor }): IssueComment => ({
                id,
                author: user?.displayName ?? botActor?.name ?? "Linear",
                body,
                at: Date.parse(createdAt),
              }),
            )
            .toSorted((a, b) => a.at - b.at),
      ),
    links: (issue) =>
      Effect.map(
        ask(
          "Links",
          `query Links($id: String!) { issue(id: $id) {
            relations(first: 50) { nodes { type relatedIssue { ${LINKED} } } }
            inverseRelations(first: 50) { nodes { type issue { ${LINKED} } } }
            attachments(first: 50) { nodes { id title url metadata } } } }`,
          { id: own(issue.id) },
          Links,
        ),
        ({ issue: { relations, inverseRelations, attachments } }) => ({
          blocks: relations.nodes
            .filter(isBlocking)
            .map(({ relatedIssue }) => linkedOf(relatedIssue)),
          blockedBy: inverseRelations.nodes
            .filter(isBlocking)
            .map(({ issue: other }) => linkedOf(other)),
          pullRequests: attachments.nodes.flatMap(pullRequestOf),
        }),
      ),
    create: Effect.fn("linear.create")(function* (target, { title, body, priority, mine }) {
      const key = own(target)
      const team = (yield* allTeams).find((one) => one.key === key)
      if (team === undefined) return yield* Failure.of(`I am in no Linear team "${key}".`)
      const { issueCreate } = yield* ask(
        "CreateIssue",
        `mutation CreateIssue($input: IssueCreateInput!) { issueCreate(input: $input) { issue { ${FIELDS} } } }`,
        {
          input: {
            ...inputOf({ title, body, priority, ...(mine ? { mine } : {}) }),
            teamId: team.id,
          },
        },
        Schema.Struct({ issueCreate: Written }),
      )
      return yield* written(issueCreate)
    }),
    update: Effect.fn("linear.update")(function* (issue, patch) {
      const { issueUpdate } = yield* ask(
        "UpdateIssue",
        `mutation UpdateIssue($id: String!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { issue { ${FIELDS} } } }`,
        { id: own(issue.id), input: inputOf(patch) },
        Schema.Struct({ issueUpdate: Written }),
      )
      return yield* written(issueUpdate)
    }),
    comment: (issue, body) =>
      ask(
        "Comment",
        "mutation Comment($input: CommentCreateInput!) { commentCreate(input: $input) { success } }",
        { input: { issueId: own(issue.id), body } },
        Schema.Struct({ commentCreate: Schema.Struct({ success: Schema.Boolean }) }),
      ).pipe(Effect.asVoid),
  }
  return source
})

const LinkedNode = Schema.Struct({
  id: Schema.String,
  identifier: Schema.String,
  title: Schema.String,
  url: Schema.String,
  state: Schema.Struct({ type: Schema.String }),
})

const Attachment = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  url: Schema.String,
  /** Whatever the integration that attached it wrote. */
  metadata: Schema.Unknown,
})

const Links = Schema.Struct({
  issue: Schema.Struct({
    relations: Schema.Struct({
      nodes: Schema.Array(Schema.Struct({ type: Schema.String, relatedIssue: LinkedNode })),
    }),
    inverseRelations: Schema.Struct({
      nodes: Schema.Array(Schema.Struct({ type: Schema.String, issue: LinkedNode })),
    }),
    attachments: Schema.Struct({ nodes: Schema.Array(Attachment) }),
  }),
})

const isBlocking = ({ type }: { readonly type: string }) => type === "blocks"

const linkedOf = ({ id, identifier, title, url, state }: typeof LinkedNode.Type): Linked => ({
  id: `${SOURCE}:${id}`,
  key: identifier,
  title,
  url,
  over: !isOpen(typeOf(state.type)),
})

const WithStatus = Schema.Struct({ status: Schema.String })
const OVER: Readonly<Record<string, boolean>> = {
  merged: true,
  closed: true,
  open: false,
  draft: false,
}

/** The address of a pull request, without the page of it that was linked, its repository and number. */
const PULL = /^(.+\/([^/]+)\/(?:-\/)?(?:pull|merge_requests)\/(\d+))/

/** An attachment that is a pull request, known by its address; nothing for any other. */
const pullRequestOf = ({
  id,
  title,
  url,
  metadata,
}: typeof Attachment.Type): ReadonlyArray<Linked> => {
  const [, , repository, number] = PULL.exec(url) ?? []
  if (number === undefined) return []
  const over = Schema.is(WithStatus)(metadata) ? (OVER[metadata.status] ?? null) : null
  return [{ id: `${SOURCE}:${id}`, key: `${repository}#${number}`, title, url, over }]
}

const Comments = Schema.Struct({
  issue: Schema.Struct({
    comments: Schema.Struct({
      nodes: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          body: Schema.String,
          createdAt: Schema.String,
          user: Schema.NullOr(Schema.Struct({ displayName: Schema.String })),
          botActor: Schema.NullOr(Schema.Struct({ name: Schema.NullOr(Schema.String) })),
        }),
      ),
    }),
  }),
})

const targetOf = ({ key, name, states }: Team): IssueTarget => ({
  id: `${SOURCE}:${key}`,
  name: `Linear, ${name}`,
  states: states.nodes
    .toSorted((a, b) => a.position - b.position)
    .map(({ id, name: called, type }) => ({ id, name: called, type: typeOf(type) })),
  priorities: true,
})
