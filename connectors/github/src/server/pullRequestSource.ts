import type {
  Check,
  PullRequest,
  PullRequestComment,
  PullRequestSource,
} from "@daive/plugin-pull-requests/contract"
import { Failure } from "@daive/sdk/plugin"
import { listParts } from "@daive/sdk/server"
import { Effect, Schema, type Stream } from "effect"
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
import { nameOf, ownId, placeOf, type Repository, repositoryOf, SOURCE } from "./repositories.ts"

const FIELDS = `id number title body url state isDraft viewerDidAuthor author { login avatarUrl }
  repository { name url owner { login } } headRefName isCrossRepository baseRefName headRefOid reviewDecision mergeable
  additions deletions createdAt updatedAt
  reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login } } } }
  latestOpinionatedReviews(first: 20) { nodes { state } }
  reviewThreads(first: 100) { nodes { isResolved } }
  commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
    ... on CheckRun { name status conclusion detailsUrl }
    ... on StatusContext { context state targetUrl } } } } } } }`

const CheckRun = Schema.Struct({
  name: Schema.String,
  status: Schema.String,
  conclusion: Schema.NullOr(Schema.String),
  detailsUrl: Schema.NullOr(Schema.String),
})
const StatusContext = Schema.Struct({
  context: Schema.String,
  state: Schema.String,
  targetUrl: Schema.NullOr(Schema.String),
})

const Node = Schema.Struct({
  id: Schema.String,
  number: Schema.Number,
  title: Schema.String,
  body: Schema.String,
  url: Schema.String,
  state: Schema.Literals(["OPEN", "MERGED", "CLOSED"]),
  isDraft: Schema.Boolean,
  viewerDidAuthor: Schema.Boolean,
  author: Schema.NullOr(Schema.Struct({ login: Schema.String, avatarUrl: Schema.String })),
  repository: RepositoryNode,
  headRefName: Schema.String,
  isCrossRepository: Schema.Boolean,
  baseRefName: Schema.String,
  headRefOid: Schema.String,
  reviewDecision: Schema.NullOr(Schema.String),
  mergeable: Schema.String,
  additions: Schema.Number,
  deletions: Schema.Number,
  createdAt: Schema.String,
  updatedAt: Schema.String,
  reviewRequests: Nodes(
    Schema.Struct({
      // A team has no login.
      requestedReviewer: Schema.NullOr(Schema.Struct({ login: Schema.optionalKey(Schema.String) })),
    }),
  ),
  latestOpinionatedReviews: Nodes(Schema.Struct({ state: Schema.String })),
  reviewThreads: Nodes(Schema.Struct({ isResolved: Schema.Boolean })),
  commits: Nodes(
    Schema.Struct({
      commit: Schema.Struct({
        statusCheckRollup: Schema.NullOr(
          Schema.Struct({ contexts: Nodes(Schema.Union([CheckRun, StatusContext])) }),
        ),
      }),
    }),
  ),
})
type Node = typeof Node.Type

const Changed = Schema.Struct({ pullRequest: Node })
/** A review is given with its pull request inside. */
const Reviewed = Schema.Struct({ pullRequestReview: Changed })

const PASSED = ["SUCCESS", "NEUTRAL", "SKIPPED"]

const checkOf = (check: typeof CheckRun.Type | typeof StatusContext.Type): Check => {
  if ("context" in check) {
    const pending = check.state === "PENDING" || check.state === "EXPECTED"
    return {
      name: check.context,
      state: pending ? "pending" : check.state === "SUCCESS" ? "passed" : "failed",
      url: check.targetUrl,
    }
  }
  const { name, status, conclusion, detailsUrl } = check
  const over = status === "COMPLETED" && conclusion !== null
  return {
    name,
    state: over ? (PASSED.includes(conclusion) ? "passed" : "failed") : "pending",
    url: detailsUrl,
  }
}

/** GitHub decides only where a rule asks for a review: elsewhere, the reviews say it. */
const reviewOf = ({
  reviewDecision,
  latestOpinionatedReviews: { nodes },
}: Node): PullRequest["review"] => {
  if (reviewDecision === "REVIEW_REQUIRED") return "required"
  const states = [reviewDecision, ...nodes.map(({ state }) => state)]
  if (states.includes("CHANGES_REQUESTED")) return "changes"
  return states.includes("APPROVED") ? "approved" : "none"
}

const STATES = { OPEN: "open", MERGED: "merged", CLOSED: "closed" } as const

const pullOf = (node: Node, me: string): PullRequest => ({
  id: `${SOURCE}:${node.id}`,
  source: SOURCE,
  ...placeAndKeyOf(node),
  title: node.title,
  body: node.body,
  url: node.url,
  state: STATES[node.state],
  draft: node.isDraft,
  author: { name: authorName(node.author), avatar: node.author?.avatarUrl ?? null },
  mine: node.viewerDidAuthor,
  reviewAsked: node.reviewRequests.nodes.some(
    ({ requestedReviewer }) => requestedReviewer?.login === me,
  ),
  reviewers: node.reviewRequests.nodes.flatMap(({ requestedReviewer }) =>
    requestedReviewer?.login === undefined ? [] : [requestedReviewer.login],
  ),
  branch: node.headRefName,
  fork: node.isCrossRepository,
  base: node.baseRefName,
  head: node.headRefOid,
  review: reviewOf(node),
  openThreads: node.reviewThreads.nodes.filter(({ isResolved }) => !isResolved).length,
  checks: node.commits.nodes.flatMap(({ commit }) =>
    (commit.statusCheckRollup?.contexts.nodes ?? []).map(checkOf),
  ),
  conflicts: node.mergeable === "UNKNOWN" ? null : node.mergeable === "CONFLICTING",
  additions: node.additions,
  deletions: node.deletions,
  createdAt: Date.parse(node.createdAt),
  updatedAt: Date.parse(node.updatedAt),
})

const Conversation = Schema.Struct({
  node: Schema.Struct({
    comments: Nodes(Said),
    reviews: Nodes(
      Schema.Struct({
        ...Said.fields,
        state: Schema.String,
        comments: Nodes(
          Schema.Struct({
            ...Said.fields,
            path: Schema.String,
            line: Schema.NullOr(Schema.Number),
          }),
        ),
      }),
    ),
  }),
})

const VERDICTS = { APPROVED: "approved", CHANGES_REQUESTED: "changes" } as const
const verdictOf = (state: string) =>
  state === "APPROVED" || state === "CHANGES_REQUESTED" ? VERDICTS[state] : null

/** What was said, in the order it was: comments, reviews, and what reviews say of a line. */
const commentsOf = ({ node }: typeof Conversation.Type): ReadonlyArray<PullRequestComment> => {
  const said = (
    { id, author, body, createdAt }: typeof Said.Type,
    about: Partial<PullRequestComment> = {},
  ): PullRequestComment => ({
    id,
    author: authorName(author),
    body,
    at: Date.parse(createdAt),
    verdict: null,
    where: null,
    ...about,
  })
  return [
    ...node.comments.nodes.map((comment) => said(comment)),
    ...node.reviews.nodes.flatMap((review) => {
      const verdict = verdictOf(review.state)
      return [
        // A review that only holds comments on lines says nothing itself.
        ...(verdict === null && review.body === "" ? [] : [said(review, { verdict })]),
        ...review.comments.nodes.map((comment) =>
          said(comment, {
            where: comment.line === null ? comment.path : `${comment.path}:${comment.line}`,
          }),
        ),
      ]
    }),
  ].toSorted((a, b) => a.at - b.at)
}

const Files = Schema.Array(
  Schema.Struct({
    filename: Schema.String,
    additions: Schema.Number,
    deletions: Schema.Number,
    patch: Schema.optionalKey(Schema.String),
  }),
)

const EVENTS = { approve: "APPROVE", changes: "REQUEST_CHANGES", comment: "COMMENT" } as const

/** The pull requests of GitHub, as `me` sees and changes them. */
export const makePullRequestSource = ({
  api,
  me,
  repositories,
  settings,
  changes,
}: {
  readonly api: Api
  /** The login of the person. */
  readonly me: string
  readonly repositories: Effect.Effect<ReadonlyArray<Repository>, Failure>
  readonly settings: Effect.Effect<{
    /** How many of those that are over stay. */
    readonly over: number
    /** In minutes. */
    readonly every: number
  }>
  readonly changes: Stream.Stream<unknown>
}): PullRequestSource => {
  /** A change, which gives the pull request as it is then: `answer` is where GitHub puts it. */
  const change = Effect.fnUntraced(function* (
    mutation: string,
    input: object,
    answer = `pullRequest { ${FIELDS} }`,
  ) {
    const type = `${mutation[0]?.toUpperCase()}${mutation.slice(1)}Input`
    const { changed } = yield* api.graphql(
      mutation,
      `mutation ${mutation}($input: ${type}!) { changed: ${mutation}(input: $input) { ${answer} } }`,
      { input },
      Schema.Struct({ changed: Schema.NullOr(Schema.Union([Changed, Reviewed])) }),
    )
    if (changed === null) return yield* Failure.of("GitHub did not keep the change.")
    const { pullRequest } = "pullRequest" in changed ? changed : changed.pullRequestReview
    return pullOf(pullRequest, me)
  })
  const placeIn = (repository: Repository) =>
    api.graphql(
      "Place",
      `query Place($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
        defaultBranchRef { name }
        refs(refPrefix: "refs/heads/", first: 100, orderBy: { field: TAG_COMMIT_DATE, direction: DESC }) { nodes { name } } } }`,
      repository,
      Schema.Struct({
        repository: Schema.Struct({
          defaultBranchRef: Schema.NullOr(Schema.Struct({ name: Schema.String })),
          refs: Nodes(Schema.Struct({ name: Schema.String })),
        }),
      }),
    )

  return {
    id: SOURCE,
    name: GitHubMessages.text("github"),
    changes,
    every: Effect.map(settings, ({ every }) => `${every} minutes` as const),
    list: Effect.flatMap(Effect.all([repositories, settings]), ([all, { over: kept }]) =>
      listParts(all, {
        nameOf: nameOf,
        isOf: ({ place }, repository) => place === placeOf(repository),
        list: (repository) =>
          Effect.map(
            api.graphql(
              "PullRequests",
              `query PullRequests($owner: String!, $name: String!, $over: Int!) { repository(owner: $owner, name: $name) {
                open: pullRequests(states: OPEN, first: 50, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { ${FIELDS} } }
                over: pullRequests(states: [MERGED, CLOSED], first: $over, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { ${FIELDS} } } } }`,
              { ...repository, over: kept },
              Listed(Node),
            ),
            ({ repository: { open, over } }) =>
              [...open.nodes, ...over.nodes].map((node) => pullOf(node, me)),
          ),
      }),
    ),
    places: Effect.gen(function* () {
      const [places, failed] = yield* Effect.partition(
        yield* repositories,
        (repository) =>
          Effect.map(placeIn(repository), ({ repository: { defaultBranchRef, refs } }) => ({
            id: placeOf(repository),
            name: nameOf(repository),
            base: defaultBranchRef?.name ?? "main",
            branches: refs.nodes.map(({ name }) => name),
          })),
        { concurrency: 4 },
      )
      // One that does not answer offers no place; when none does, the reason is worth more.
      const [failure] = failed
      return places.length === 0 && failure !== undefined ? yield* failure : places
    }),
    comments: ({ id }) =>
      Effect.map(
        api.graphql(
          "Conversation",
          `query Conversation($id: ID!) { node(id: $id) { ... on PullRequest {
            comments(last: 50) { nodes { id author { login } body createdAt } }
            reviews(last: 50) { nodes { id author { login } body createdAt state
              comments(first: 50) { nodes { id author { login } body createdAt path line } } } } } } }`,
          { id: ownId(id) },
          Conversation,
        ),
        commentsOf,
      ),
    files: ({ place, key }) => {
      const { owner, name } = repositoryOf(place)
      const number = key.slice(key.lastIndexOf("#") + 1)
      return Effect.map(
        api.get(`/repos/${owner}/${name}/pulls/${number}/files?per_page=100`, Files),
        (files) =>
          files.map(({ filename, additions, deletions, patch }) => ({
            path: filename,
            additions,
            deletions,
            patch: patch ?? null,
          })),
      )
    },
    comment: ({ id }, body) => addComment(api, id, body),
    review: ({ id }, verdict, body) =>
      // Without `body`, GitHub takes an approval that says nothing.
      change(
        "addPullRequestReview",
        {
          pullRequestId: ownId(id),
          event: EVENTS[verdict],
          ...(body.trim() === "" ? {} : { body }),
        },
        `pullRequestReview { pullRequest { ${FIELDS} } }`,
      ),
    merge: ({ id, head }, method) =>
      change("mergePullRequest", {
        pullRequestId: ownId(id),
        expectedHeadOid: head,
        mergeMethod: method.toUpperCase(),
      }),
    moveOnto: ({ id }, base) =>
      change("updatePullRequest", { pullRequestId: ownId(id), baseRefName: base }),
    create: Effect.fn("github.createPullRequest")(function* (
      place,
      { title, body, branch, base, draft },
    ) {
      return yield* change("createPullRequest", {
        repositoryId: yield* repositoryId(api, place),
        title,
        body,
        headRefName: branch,
        baseRefName: base,
        draft,
      })
    }),
  }
}
