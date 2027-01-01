import { Failure } from "@daive/sdk/plugin"
import {
  Contracts,
  defineServerPlugin,
  type Feed,
  makeMirror,
  Settings,
  statusOf,
  Waiting,
} from "@daive/sdk/server"
import { Effect, Stream } from "effect"
import { BLOCK_WORDS } from "../shared/blockWords.ts"
import { PullRequestsMessages } from "../shared/messages.ts"
import { pullRequests } from "../shared/plugin.ts"
import { PullRequest, type PullRequestDraft, type Verdict } from "../shared/pullRequest.ts"
import { askOf, blocksOf, childrenOf, stackOf } from "../shared/rules.ts"
import { hrefOf, makeTell, offerActions, titleOf } from "./automation.ts"
import { type PullRequestSource, PullRequestSources } from "./contract.ts"

type Feeds = ReadonlyArray<Feed<PullRequest, PullRequestSource>>

const pullsIn = (feeds: Feeds) =>
  feeds.flatMap(({ items }) => items).toSorted((a, b) => b.updatedAt - a.updatedAt)

const REASONS = {
  review: PullRequestsMessages.text("askReview"),
  merge: PullRequestsMessages.text("askMerge"),
  fix: PullRequestsMessages.text("askFix"),
} as const
/** Someone else waits behind a review; the others wait behind nobody. */
const ORDER = ["review", "merge", "fix"]

const waitingIn = (feeds: Feeds) => {
  const all = pullsIn(feeds)
  return all
    .flatMap((pull) => {
      const ask = askOf(pull, all)
      return ask === null ? [] : [{ pull, ask }]
    })
    .toSorted((a, b) => ORDER.indexOf(a.ask) - ORDER.indexOf(b.ask))
    .map(({ pull, ask }) => ({
      id: pull.id,
      title: titleOf(pull),
      reason: REASONS[ask],
      href: hrefOf(pull),
      at: pull.updatedAt,
    }))
}

/** What answers the pages of the pull requests, and keeps what the sources hold. */
export const answers = () =>
  pullRequests.rpcs.toLayer(
    Effect.gen(function* () {
      const contracts = yield* Contracts
      const waiting = yield* Waiting
      const settings = (yield* Settings).of(pullRequests)

      const showWaiting = Effect.fnUntraced(function* (feeds: Feeds) {
        const { waiting: wanted } = yield* settings.get
        yield* waiting.show(wanted ? waitingIn(feeds) : [])
      })
      const mirror = yield* makeMirror({
        name: "read",
        contract: PullRequestSources,
        item: PullRequest,
        every: "1 minute",
        onChange: showWaiting,
        onRenewal: yield* makeTell,
      })
      yield* settings.changes.pipe(
        Stream.runForEach(() => Effect.flatMap(mirror.feeds, showWaiting)),
        Effect.forkScoped,
      )
      const all = Effect.map(mirror.feeds, pullsIn)

      const details = Effect.fnUntraced(function* (id: string) {
        const { item, source } = yield* mirror.find(id)
        return yield* Effect.all(
          { comments: source.comments(item), files: source.files(item) },
          { concurrency: "unbounded" },
        )
      })
      const comment = Effect.fnUntraced(function* (id: string, body: string) {
        const { item, source } = yield* mirror.find(id)
        yield* source.comment(item, body)
        yield* mirror.put(source.id, item)
      })
      const review = Effect.fnUntraced(function* (id: string, verdict: Verdict, body: string) {
        if (verdict !== "approve" && body.trim() === "") {
          return yield* Failure.of("This verdict needs words.")
        }
        const { item, source } = yield* mirror.find(id)
        yield* mirror.put(source.id, yield* source.review(item, verdict, body))
      })
      const merge = Effect.fnUntraced(function* (id: string, head: string, moveChildren: boolean) {
        const { item, source } = yield* mirror.find(id)
        const pulls = yield* all
        const [block] = blocksOf(item, pulls)
        if (block !== undefined) {
          return yield* new Failure({ reason: PullRequestsMessages.text(BLOCK_WORDS[block]) })
        }
        const { mergeWith } = yield* settings.get
        yield* mirror.put(source.id, yield* source.merge({ ...item, head }, mergeWith))
        if (!moveChildren) return
        for (const child of childrenOf(item, pulls)) {
          yield* mirror.put(source.id, yield* source.moveOnto(child, item.base))
        }
      })
      const create = Effect.fnUntraced(function* (place: string, draft: PullRequestDraft) {
        const sources = yield* contracts.sources(PullRequestSources)
        const source = sources.find(({ id }) => place.startsWith(`${id}:`))
        if (source === undefined) return yield* Failure.of(`Nothing holds "${place}" now.`)
        const pull = yield* source.create(place, draft)
        yield* mirror.put(source.id, pull)
        return pull
      })

      yield* offerActions({
        all,
        find: (id) => Effect.map(mirror.find(id), ({ item }) => item),
        details,
        create,
        comment,
        review,
        merge: (id, head) => merge(id, head, true),
      })

      return {
        ListPullRequests: () =>
          Effect.map(mirror.feeds, (feeds) => ({
            pulls: pullsIn(feeds),
            sources: feeds.map(statusOf),
          })),
        ReadPullRequest: Effect.fnUntraced(function* ({ id }) {
          const { item: pull, source } = yield* mirror.find(id)
          const live = yield* Effect.result(details(id))
          const known = { pull, source: source.name, stack: stackOf(pull, yield* all) }
          return live._tag === "Success"
            ? { ...known, live: live.success, problem: null }
            : { ...known, live: null, problem: live.failure.reason }
        }),
        CommentPullRequest: ({ id, body }) => comment(id, body),
        ReviewPullRequest: ({ id, verdict, body }) => review(id, verdict, body),
        MergePullRequest: ({ id, head, moveChildren }) => merge(id, head, moveChildren),
        ListPlaces: Effect.fnUntraced(function* () {
          const sources = yield* contracts.sources(PullRequestSources)
          return (yield* Effect.forEach(sources, ({ places }) => places)).flat()
        }),
        CreatePullRequest: ({ place, draft }) => create(place, draft),
        RefreshPullRequests: () => mirror.refresh,
      }
    }),
  )

export default defineServerPlugin(pullRequests, answers)
