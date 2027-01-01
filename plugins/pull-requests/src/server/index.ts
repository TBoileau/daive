import { Failure } from "@daive/sdk/plugin"
import {
  Changes,
  Contracts,
  defineServerPlugin,
  type Feed,
  makeMirror,
  Settings,
  serveStore,
  statusOf,
} from "@daive/sdk/server"
import { Effect } from "effect"
import { BLOCK_WORDS } from "../shared/blockWords.ts"
import { PullRequestsMessages } from "../shared/messages.ts"
import { pullRequests } from "../shared/plugin.ts"
import {
  type ChangedFile,
  PullRequest,
  type PullRequestDraft,
  pullHref,
  titleOf,
  type Unmoved,
  type Verdict,
} from "../shared/pullRequest.ts"
import {
  blocksOf,
  childrenOf,
  hasBranch,
  needsWords,
  stackOf,
  standingIn,
} from "../shared/rules.ts"
import { pullsStore } from "../shared/store.ts"
import { makeTell, offerActions, whole } from "./automation.ts"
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
  return standingIn(pullsIn(feeds))
    .flatMap((pull) => (pull.ask === null ? [] : [{ pull, ask: pull.ask }]))
    .toSorted((a, b) => ORDER.indexOf(a.ask) - ORDER.indexOf(b.ask))
    .map(({ pull, ask }) => ({
      id: pull.id,
      title: titleOf(pull),
      reason: REASONS[ask],
      href: pullHref(pull.id),
      at: pull.updatedAt,
    }))
}

/** What answers the pages of the pull requests, and keeps what the sources hold. */
export const answers = () =>
  pullRequests.rpcs.toLayer(
    Effect.gen(function* () {
      const changes = yield* Changes
      const contracts = yield* Contracts
      const settings = (yield* Settings).of(pullRequests)

      const mirror = yield* makeMirror({
        name: "read",
        contract: PullRequestSources,
        item: PullRequest,
        every: "1 minute",
        waiting: { settings, among: waitingIn },
        onRenewal: yield* makeTell,
      })
      const all = Effect.map(mirror.feeds, pullsIn)

      /** What the last pages asked for: the files of a commit stay the same, and are long. */
      const files = new Map<string, ReadonlyArray<ChangedFile>>()
      const filesOf = Effect.fnUntraced(function* (pull: PullRequest, source: PullRequestSource) {
        const key = `${pull.id} ${pull.head} ${pull.base}`
        const known = files.get(key)
        if (known !== undefined) return known
        const read = yield* source.files(pull)
        files.set(key, read)
        for (const old of [...files.keys()].slice(0, -10)) files.delete(old)
        return read
      })
      const details = Effect.fnUntraced(function* (id: string) {
        const { item, source } = yield* mirror.find(id)
        return yield* Effect.all(
          { comments: source.comments(item), files: filesOf(item, source) },
          { concurrency: "unbounded" },
        )
      })
      const comment = Effect.fnUntraced(function* (id: string, body: string) {
        const { item, source } = yield* mirror.find(id)
        yield* source.comment(item, body)
        yield* changes.publish
      })
      const review = Effect.fnUntraced(function* (id: string, verdict: Verdict, body: string) {
        if (needsWords(verdict) && body.trim() === "") {
          return yield* Failure.of("This verdict needs words.")
        }
        yield* mirror.change(id, (item, source) => source.review(item, verdict, body))
      })
      const merge = Effect.fnUntraced(function* (id: string, head: string, moveChildren: boolean) {
        // What blocks it is known of the commit that was last read: that one alone may be merged.
        if ((yield* mirror.find(id)).item.head !== head) yield* mirror.refresh
        const { item } = yield* mirror.find(id)
        if (item.head !== head) {
          return yield* new Failure({ reason: PullRequestsMessages.text("hasMoved") })
        }
        const pulls = yield* all
        const [block] = blocksOf(item, pulls)
        if (block !== undefined) {
          return yield* new Failure({ reason: PullRequestsMessages.text(BLOCK_WORDS[block]) })
        }
        const { mergeWith } = yield* settings.get
        yield* mirror.change(id, (_item, source) => source.merge(item, mergeWith))
        // It is merged by now: a child that cannot be moved is said, and stops nothing.
        const unmoved: Array<Unmoved> = []
        for (const child of moveChildren ? childrenOf(item, pulls) : []) {
          yield* mirror
            .change(child.id, (_child, source) => source.moveOnto(child, item.base))
            .pipe(
              Effect.catch(({ reason }) =>
                Effect.sync(() => unmoved.push({ key: child.key, reason })),
              ),
            )
        }
        return unmoved
      })
      const create = (place: string, draft: PullRequestDraft) =>
        mirror.create(place, (source) => source.create(place, draft))

      yield* serveStore(pullsStore, {
        items: Effect.map(all, standingIn),
        tell: (pull) =>
          details(pull.id).pipe(
            Effect.orElseSucceed(() => null),
            Effect.map((known) => whole(pull, known)),
          ),
        checkout: (pull) => ({
          remote: pull.repository ?? null,
          branch: hasBranch(pull) ? pull.branch : null,
        }),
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
