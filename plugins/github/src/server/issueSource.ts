import type {
  Issue,
  IssueComment,
  IssuePatch,
  IssueSource,
  IssueState,
} from "@daive/plugin-issues/contract"
import type { Account } from "@daive/sdk/plugin"
import { Failure } from "@daive/sdk/plugin"
import { listParts } from "@daive/sdk/server"
import { Effect, Schema, type Stream } from "effect"
import { GitHubMessages } from "../shared/messages.ts"
import type { Api } from "./api.ts"
import { nameOf, ownId, placeOf, type Repository, repositoryOf, SOURCE } from "./repositories.ts"

/** An issue of GitHub is open or closed, for one reason or the other: it knows no other state. */
const OPEN: IssueState = { id: "OPEN", name: "Open", type: "todo" }
const COMPLETED: IssueState = { id: "COMPLETED", name: "Completed", type: "done" }
const NOT_PLANNED: IssueState = { id: "NOT_PLANNED", name: "Not planned", type: "canceled" }
const STATES = [OPEN, COMPLETED, NOT_PLANNED]

const FIELDS = `id number title body url state stateReason createdAt updatedAt
  repository { name owner { login } } assignees(first: 10) { nodes { id login avatarUrl } }
  labels(first: 20) { nodes { name } } milestone { title url }`

const Nodes = <S extends Schema.Top>(node: S) => Schema.Struct({ nodes: Schema.Array(node) })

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
  repository: Schema.Struct({
    name: Schema.String,
    owner: Schema.Struct({ login: Schema.String }),
  }),
  assignees: Nodes(
    Schema.Struct({ id: Schema.String, login: Schema.String, avatarUrl: Schema.String }),
  ),
  labels: Schema.NullOr(Nodes(Schema.Struct({ name: Schema.String }))),
  milestone: Schema.NullOr(Schema.Struct({ title: Schema.String, url: Schema.String })),
})
type Node = typeof Node.Type

const stateOf = ({ state, stateReason }: Node) =>
  state === "OPEN" ? OPEN : stateReason === "COMPLETED" ? COMPLETED : NOT_PLANNED

const issueOf = (node: Node, me: string): Issue => {
  const mine = node.assignees.nodes.find(({ id }) => id === me)
  const assignee = mine ?? node.assignees.nodes[0]
  return {
    id: `${SOURCE}:${node.id}`,
    source: SOURCE,
    target: placeOf({ owner: node.repository.owner.login, name: node.repository.name }),
    key: `${node.repository.name}#${node.number}`,
    title: node.title,
    body: node.body,
    state: stateOf(node),
    priority: 0,
    assignee: assignee === undefined ? null : { name: assignee.login, avatar: assignee.avatarUrl },
    mine: mine !== undefined,
    labels: node.labels?.nodes.map(({ name }) => name) ?? [],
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

const Listed = Schema.Struct({
  repository: Schema.Struct({ open: Nodes(Node), over: Nodes(Node) }),
})

const Comments = Schema.Struct({
  node: Schema.Struct({
    comments: Nodes(
      Schema.Struct({
        id: Schema.String,
        author: Schema.NullOr(Schema.Struct({ login: Schema.String })),
        body: Schema.String,
        createdAt: Schema.String,
      }),
    ),
  }),
})

/** The issues of GitHub, as `account` sees and changes them. */
export const makeIssueSource = ({
  api,
  account,
  repositories,
  changes,
}: {
  readonly api: Api
  readonly account: Account
  readonly repositories: Effect.Effect<ReadonlyArray<Repository>, Failure>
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
    list: Effect.flatMap(repositories, (all) =>
      listParts(all, {
        nameOf,
        isOf: ({ target }, repository) => target === placeOf(repository),
        list: (repository) =>
          Effect.map(
            api.graphql(
              "Issues",
              `query Issues($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
                open: issues(states: OPEN, first: 100, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { ${FIELDS} } }
                over: issues(states: CLOSED, first: 20, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { ${FIELDS} } } } }`,
              repository,
              Listed,
            ),
            ({ repository: { open, over } }) =>
              [...open.nodes, ...over.nodes].map((node) => issueOf(node, account.id)),
          ),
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
              author: author?.login ?? "ghost",
              body,
              at: Date.parse(createdAt),
            }),
          ),
      ),
    create: Effect.fn("github.createIssue")(function* (target, { title, body, mine }) {
      const { repository } = yield* api.graphql(
        "Repository",
        "query Repository($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id } }",
        repositoryOf(target),
        Schema.Struct({ repository: Schema.Struct({ id: Schema.String }) }),
      )
      const { createIssue } = yield* api.graphql(
        "createIssue",
        `mutation createIssue($input: CreateIssueInput!) { createIssue(input: $input) { issue { ${FIELDS} } } }`,
        {
          input: {
            repositoryId: repository.id,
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
      return yield* read(id)
    }),
    comment: ({ id }, body) =>
      run("addComment", "AddCommentInput", { subjectId: ownId(id), body }).pipe(Effect.asVoid),
  }
}
