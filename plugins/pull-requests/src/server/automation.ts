import type { Failure } from "@daive/sdk/plugin"
import { Actions, Events, type Renewal } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import { PullRequestsMessages } from "../shared/messages.ts"
import { pullRequests } from "../shared/plugin.ts"
import {
  type ChangedFile,
  type PullRequest,
  type PullRequestComment,
  PullRequestDraft,
  type Unmoved,
  Verdict,
} from "../shared/pullRequest.ts"
import { stageOf } from "../shared/rules.ts"

export const hrefOf = ({ id }: PullRequest) => `/pull-requests/${encodeURIComponent(id)}`
export const titleOf = ({ key, title }: PullRequest) => `${key} ${title}`

/** A pull request as scripts and agents get it, with where it stands among `all`. */
const told = (pull: PullRequest, all: ReadonlyArray<PullRequest>) => {
  const { id, place, key, title, body, url, author, mine, branch, base, head, review } = pull
  return {
    ...{ id, place, key, title, body, url, mine, branch, base, head, review },
    author: author.name,
    stage: stageOf(pull, all),
    checks: pull.checks.map(({ name, state }) => ({ name, state })),
  }
}

/** Clocks differ a little, and a list may have been asked just before one was opened. */
const MARGIN = 5 * 60 * 1000
const hasFailed = ({ checks }: PullRequest) => checks.some(({ state }) => state === "failed")

/** What happened to the pull requests of a source between two reads. */
const eventsOf = ({ before, after, since }: Renewal<PullRequest>) => {
  const known = new Map(before.map((pull) => [pull.id, pull]))
  return after.flatMap((pull) => {
    const was = known.get(pull.id)
    // One that is old may only now be listed, with its repository for instance: nothing happened.
    const isNews = pull.state === "open" && (was !== undefined || pull.updatedAt > since - MARGIN)
    const holds = {
      opened: was === undefined && pull.state === "open" && pull.createdAt > since - MARGIN,
      reviewAsked: isNews && pull.reviewAsked && was?.reviewAsked !== true,
      checksFailed: isNews && hasFailed(pull) && !(was !== undefined && hasFailed(was)),
      merged: pull.state === "merged" && was?.state === "open",
    } satisfies Record<keyof typeof pullRequests.events, boolean>
    return (["opened", "reviewAsked", "checksFailed", "merged"] as const)
      .filter((event) => holds[event])
      .map((event) => [event, pull] as const)
  })
}

/** Says what each read of a source shows that happened. */
export const makeTell = Effect.map(Events, (events) => {
  const { emit } = events.of(pullRequests)
  return (renewal: Renewal<PullRequest>) =>
    Effect.forEach(
      eventsOf(renewal),
      ([event, pull]) =>
        emit(event, {
          title: titleOf(pull),
          href: hrefOf(pull),
          data: told(pull, renewal.after),
        }),
      { discard: true },
    )
})

/** What the pages do too. */
interface Deeds {
  readonly all: Effect.Effect<ReadonlyArray<PullRequest>>
  readonly find: (id: string) => Effect.Effect<PullRequest, Failure>
  readonly details: (id: string) => Effect.Effect<
    {
      readonly comments: ReadonlyArray<PullRequestComment>
      readonly files: ReadonlyArray<ChangedFile>
    },
    Failure
  >
  readonly create: (place: string, draft: PullRequestDraft) => Effect.Effect<PullRequest, Failure>
  readonly comment: (id: string, body: string) => Effect.Effect<void, Failure>
  readonly review: (id: string, verdict: Verdict, body: string) => Effect.Effect<void, Failure>
  readonly merge: (id: string, head: string) => Effect.Effect<ReadonlyArray<Unmoved>, Failure>
}

const byId = { id: Schema.String }
const words = PullRequestsMessages.text

/** What scripts and agents may do with pull requests. */
export const offerActions = Effect.fnUntraced(function* (deeds: Deeds) {
  const { provide } = yield* Actions
  yield* provide({
    name: "list",
    title: words("actionList"),
    help: "Gives the open pull requests, each with its stage: what it waits for.",
    effect: "read",
    input: Schema.Struct({}),
    run: () =>
      Effect.map(deeds.all, (all) =>
        all.filter(({ state }) => state === "open").map((pull) => told(pull, all)),
      ),
  })
  yield* provide({
    name: "read",
    title: words("actionRead"),
    help: "Gives the pull request `id`, its comments and its files with their patch.",
    effect: "read",
    input: Schema.Struct(byId),
    run: ({ id }) =>
      Effect.map(
        Effect.all({ pull: deeds.find(id), all: deeds.all, details: deeds.details(id) }),
        ({ pull, all, details }) => ({ ...told(pull, all), ...details }),
      ),
  })
  yield* provide({
    name: "create",
    title: words("actionCreate"),
    help: "Opens a pull request from a branch that is pushed already. `place` is the one of another.",
    effect: "write",
    input: Schema.Struct({ place: Schema.String, ...PullRequestDraft.fields }),
    about: ({ place, title, branch, base }) =>
      Effect.succeed(words("aboutCreate", { title, branch, base, place })),
    run: ({ place, ...draft }) =>
      Effect.map(Effect.all([deeds.create(place, draft), deeds.all]), ([pull, all]) =>
        told(pull, all),
      ),
  })
  yield* provide({
    name: "comment",
    title: words("actionComment"),
    help: "Adds a comment, in Markdown, to the pull request `id`.",
    effect: "write",
    input: Schema.Struct({ ...byId, body: Schema.NonEmptyString }),
    about: ({ id }) =>
      Effect.map(deeds.find(id), (pull) => words("aboutComment", { pull: titleOf(pull) })),
    run: ({ id, body }) => deeds.comment(id, body),
  })
  yield* provide({
    name: "review",
    title: words("actionReview"),
    help: "Reviews the pull request `id`, in the name of the person: `verdict` needs a `body` unless it approves.",
    effect: "write",
    input: Schema.Struct({ ...byId, verdict: Verdict, body: Schema.String }),
    about: ({ id, verdict }) =>
      Effect.map(deeds.find(id), (pull) =>
        words("aboutReview", { pull: titleOf(pull), verdict: words(VERDICTS[verdict]) }),
      ),
    run: ({ id, verdict, body }) => deeds.review(id, verdict, body),
  })
  yield* provide({
    name: "merge",
    title: words("actionMerge"),
    help: "Merges the pull request `id` at the commit `head`, when nothing blocks it. Those stacked on it then go into its base.",
    effect: "write",
    input: Schema.Struct({ ...byId, head: Schema.String }),
    about: ({ id }) =>
      Effect.map(deeds.find(id), (pull) =>
        words("aboutMerge", { pull: titleOf(pull), base: pull.base, place: pull.place }),
      ),
    run: ({ id, head }) =>
      Effect.map(deeds.merge(id, head), (unmoved) => ({
        merged: true,
        notMoved: unmoved.map(({ key }) => key),
      })),
  })
})

const VERDICTS = { approve: "approve", changes: "askChanges", comment: "onlyComment" } as const
