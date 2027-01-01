import type {
  Issue,
  IssueComment,
  IssuePatch,
  IssueSource,
  IssueState,
  Linked,
} from "@daive/plugin-issues/contract"
import type { Account } from "@daive/sdk/plugin"
import { Failure } from "@daive/sdk/plugin"
import { listParts } from "@daive/sdk/server"
import { Effect, Schema, type Stream, Struct } from "effect"
import { GitHubMessages } from "../shared/messages.ts"
import type { Api } from "./api.ts"
import {
  addComment,
  authorName,
  Listed,
  Nodes,
  placeAndKeyOf,
  RepositoryNode,
  repositoryId,
  Said,
} from "./nodes.ts"
import { nameOf, ownId, placeOf, type Repository, SOURCE } from "./repositories.ts"

/** An issue of GitHub is open or closed, for one reason or the other: it knows no other state. */
const OPEN: IssueState = { id: "OPEN", name: "Open", type: "todo" }
const COMPLETED: IssueState = { id: "COMPLETED", name: "Completed", type: "done" }
const NOT_PLANNED: IssueState = { id: "NOT_PLANNED", name: "Not planned", type: "canceled" }
const STATES = [OPEN, COMPLETED, NOT_PLANNED]

const FIELDS = `id number title body url state stateReason createdAt updatedAt
  repository { name url owner { login } } assignees(first: 10) { nodes { id login avatarUrl } }
  labels(first: 20) { nodes { name } } milestone { title url state }`
/** Apart: a company server may not know it, and an app may not be let see pull requests. */
const PULLS = "closedByPullRequestsReferences(first: 10, includeClosedPrs: true) { nodes { url } }"

const LINKED = "nodes { id number title url state repository { name url owner { login } } }"

const Node = Schema.Struct({
  id: Schema.String,
  number: Schema.Number,
  title: Schema.String,
  body: Schema.String,
  url: Schema.String,
  state: Schema.String,
  stateReason: Schema.NullOr(Schema.String),
  createdAt: Schema.String,
  updatedAt: Schema.String,
  repository: RepositoryNode,
  assignees: Nodes(
    Schema.Struct({ id: Schema.String, login: Schema.String, avatarUrl: Schema.String }),
  ),
  labels: Schema.NullOr(Nodes(Schema.Struct({ name: Schema.String }))),
  milestone: Schema.NullOr(
    Schema.Struct({ title: Schema.String, url: Schema.String, state: Schema.String }),
  ),
  /** What I may not see comes as `null`, and all of it where pull requests are off. */
  closedByPullRequestsReferences: Schema.optionalKey(
    Schema.NullOr(Nodes(Schema.NullOr(Schema.Struct({ url: Schema.String })))),
  ),
})
type Node = typeof Node.Type

const stateOf = ({ state, stateReason }: Node) =>
  state === "OPEN" ? OPEN : stateReason === "COMPLETED" ? COMPLETED : NOT_PLANNED

const issueOf = (node: Node, me: string): Issue => {
  const { place: target, key, repository } = placeAndKeyOf(node)
  const mine = node.assignees.nodes.find(({ id }) => id === me)
  const assignee = mine ?? node.assignees.nodes[0]
  return {
    id: `${SOURCE}:${node.id}`,
    source: SOURCE,
    target,
    key,
    title: node.title,
    body: node.body,
    state: stateOf(node),
    priority: 0,
    assignee: assignee === undefined ? null : { name: assignee.login, avatar: assignee.avatarUrl },
    mine: mine !== undefined,
    labels: node.labels?.nodes.map(({ name }) => name) ?? [],
    repository,
    ...(node.milestone === null ? {} : { milestone: node.milestone.title }),
    closed: node.milestone?.state === "CLOSED" ? ["milestone"] : [],
    ...(node.closedByPullRequestsReferences === undefined
      ? {}
      : {
          pullRequests: (node.closedByPullRequestsReferences?.nodes ?? []).flatMap((pull) =>
            pull === null ? [] : [pull.url],
          ),
        }),
    url: node.url,
    createdAt: Date.parse(node.createdAt),
    updatedAt: Date.parse(node.updatedAt),
    extras:
      node.milestone === null
        ? []
        : [
            {
              label: GitHubMessages.text("milestone"),
              value: node.milestone.title,
              url: node.milestone.url,
            },
          ],
  }
}

const Comments = Schema.Struct({ node: Schema.Struct({ comments: Nodes(Said) }) })

const LinkedNode = Node.mapFields(
  Struct.pick(["id", "number", "title", "url", "state", "repository"]),
)

/** What I may not see comes as `null`. */
const LinkedNodes = Nodes(Schema.NullOr(LinkedNode))
const Blocking = Schema.Struct({
  node: Schema.Struct({ blockedBy: LinkedNodes, blocking: LinkedNodes }),
})
const ClosedBy = Schema.Struct({
  /** `null` where pull requests are off. */
  node: Schema.Struct({ closedByPullRequestsReferences: Schema.NullOr(LinkedNodes) }),
})

const linkedOf = (node: typeof LinkedNode.Type): Linked => ({
  id: `${SOURCE}:${node.id}`,
  key: placeAndKeyOf(node).key,
  title: node.title,
  over: node.state !== "OPEN",
  url: node.url,
})

const allOf = ({ nodes }: typeof LinkedNodes.Type) =>
  nodes.flatMap((node) => (node === null ? [] : [linkedOf(node)]))

/** The issues of GitHub, as `account` sees and changes them. */
export const makeIssueSource = ({
  api,
  account,
  repositories,
  settings,
  changes,
}: {
  readonly api: Api
  readonly account: Account
  readonly repositories: Effect.Effect<ReadonlyArray<Repository>, Failure>
  readonly settings: Effect.Effect<{
    /** How many of those that are over stay. */
    readonly over: number
    /** In minutes. */
    readonly every: number
  }>
  readonly changes: Stream.Stream<unknown>
}): IssueSource => {
  const run = (operation: string, type: string, input: object) =>
    api.graphql(
      operation,
      `mutation ${operation}($input: ${type}!) { ${operation}(input: $input) { clientMutationId } }`,
      { input },
      Schema.Unknown,
    )
  const read = (id: string) =>
    Effect.map(
      api.graphql(
        "Issue",
        `query Issue($id: ID!) { node(id: $id) { ... on Issue { ${FIELDS} } } }`,
        { id },
        Schema.Struct({ node: Node }),
      ),
      ({ node }) => issueOf(node, account.id),
    )

  return {
    id: SOURCE,
    name: GitHubMessages.text("github"),
    changes,
    every: Effect.map(settings, ({ every }) => `${every} minutes` as const),
    list: Effect.flatMap(Effect.all([repositories, settings]), ([all, { over: kept }]) =>
      listParts(all, {
        nameOf,
        isOf: ({ target }, repository) => target === placeOf(repository),
        list: (repository) => {
          const listWith = (fields: string) =>
            api.graphql(
              "Issues",
              `query Issues($owner: String!, $name: String!, $over: Int!) { repository(owner: $owner, name: $name) {
                open: issues(states: OPEN, first: 100, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { ${fields} } }
                over: issues(states: CLOSED, first: $over, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { ${fields} } } } }`,
              { ...repository, over: kept },
              Listed(Node),
            )
          return listWith(`${FIELDS} ${PULLS}`).pipe(
            Effect.catch((failure) =>
              /doesn't exist on type|doesn't accept argument|not accessible by/i.test(
                failure.message,
              )
                ? listWith(FIELDS)
                : Effect.fail(failure),
            ),
            Effect.map(({ repository: { open, over } }) =>
              [...open.nodes, ...over.nodes].map((node) => issueOf(node, account.id)),
            ),
          )
        },
      }),
    ),
    targets: Effect.map(repositories, (all) =>
      all.map((repository) => ({
        id: placeOf(repository),
        name: `GitHub, ${nameOf(repository)}`,
        states: STATES,
        priorities: false,
      })),
    ),
    comments: ({ id }) =>
      Effect.map(
        api.graphql(
          "Comments",
          `query Comments($id: ID!) { node(id: $id) { ... on Issue {
            comments(last: 50) { nodes { id author { login } body createdAt } } } } }`,
          { id: ownId(id) },
          Comments,
        ),
        ({ node }) =>
          node.comments.nodes.map(
            ({ id: key, author, body, createdAt }): IssueComment => ({
              id: key,
              author: authorName(author),
              body,
              at: Date.parse(createdAt),
            }),
          ),
      ),
    links: Effect.fn("github.links")(function* ({ id }) {
      const ask = <A, I>(operation: string, fields: string, schema: Schema.Codec<A, I>) =>
        api.graphql(
          operation,
          `query ${operation}($id: ID!) { node(id: $id) { ... on Issue { ${fields} } } }`,
          { id: ownId(id) },
          schema,
        )
      const unknown = { blockedBy: null, blocks: null }
      const [blocking, pullRequests] = yield* Effect.all(
        [
          ask(
            "Blocking",
            `blockedBy(first: 50) { ${LINKED} } blocking(first: 50) { ${LINKED} }`,
            Blocking,
          ).pipe(
            Effect.map(({ node: { blockedBy, blocking } }) => ({
              blockedBy: allOf(blockedBy),
              blocks: allOf(blocking),
            })),
            // The server of a company may be older than this, and refuses what it does not know.
            Effect.catch((failure) =>
              /doesn't exist on type/.test(failure.message)
                ? Effect.succeed(unknown)
                : Effect.fail(failure),
            ),
          ),
          ask(
            "ClosedBy",
            `closedByPullRequestsReferences(first: 20, includeClosedPrs: true) { ${LINKED} }`,
            ClosedBy,
          ).pipe(
            Effect.map(({ node: { closedByPullRequestsReferences: pulls } }) =>
              pulls === null ? [] : allOf(pulls),
            ),
          ),
        ],
        { concurrency: "unbounded" },
      )
      return { ...blocking, pullRequests }
    }),
    create: Effect.fn("github.createIssue")(function* (target, { title, body, mine }) {
      const { createIssue } = yield* api.graphql(
        "createIssue",
        `mutation createIssue($input: CreateIssueInput!) { createIssue(input: $input) { issue { ${FIELDS} } } }`,
        {
          input: {
            repositoryId: yield* repositoryId(api, target),
            title,
            body,
            ...(mine ? { assigneeIds: [account.id] } : {}),
          },
        },
        Schema.Struct({ createIssue: Schema.NullOr(Schema.Struct({ issue: Node })) }),
      )
      return createIssue === null
        ? yield* Failure.of("GitHub did not keep the issue.")
        : issueOf(createIssue.issue, account.id)
    }),
    // GitHub has one request for each of these, and the last one says what came of them all.
    update: Effect.fn("github.updateIssue")(function* (issue: Issue, patch: IssuePatch) {
      const { title, body, state, mine } = patch
      const id = ownId(issue.id)
      if (title !== undefined || body !== undefined) {
        yield* run("updateIssue", "UpdateIssueInput", {
          id,
          ...(title === undefined ? {} : { title }),
          ...(body === undefined ? {} : { body }),
        })
      }
      if (mine !== undefined) {
        const people = { assignableId: id, assigneeIds: [account.id] }
        yield* mine
          ? run("addAssigneesToAssignable", "AddAssigneesToAssignableInput", people)
          : run("removeAssigneesFromAssignable", "RemoveAssigneesFromAssignableInput", people)
      }
      if (state === OPEN.id) yield* run("reopenIssue", "ReopenIssueInput", { issueId: id })
      else if (state !== undefined) {
        yield* run("closeIssue", "CloseIssueInput", { issueId: id, stateReason: state })
      }
      const { pullRequests } = issue
      return { ...(yield* read(id)), ...(pullRequests === undefined ? {} : { pullRequests }) }
    }),
    comment: ({ id }, body) => addComment(api, id, body),
  }
}
