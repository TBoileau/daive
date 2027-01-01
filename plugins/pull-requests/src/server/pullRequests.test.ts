import { literal } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { Contracts, storeContract } from "@daive/sdk/server"
import { pluginServices, recordAutomation } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { RpcTest } from "effect/rpc"
import { pullRequests } from "../shared/plugin.ts"
import type { PullRequest } from "../shared/pullRequest.ts"
import { pull } from "../testing/pull.ts"
import { type PullRequestSource, PullRequestSources } from "./contract.ts"
import { answers } from "./index.ts"

/** A service that holds `pulls`, and refuses to merge a commit that is not the last. */
const service = (pulls: Array<PullRequest>): PullRequestSource => {
  const change = (id: string, over: Partial<PullRequest>) => {
    const index = pulls.findIndex((one) => one.id === id)
    const next = { ...(pulls[index] as PullRequest), ...over }
    pulls[index] = next
    return next
  }
  return {
    id: "acme",
    name: literal("Acme"),
    list: Effect.sync(() => [...pulls]),
    places: Effect.succeed([]),
    comments: () => Effect.succeed([]),
    files: () => Effect.succeed([]),
    comment: () => Effect.void,
    log: (_pull, { name }) =>
      Effect.succeed(Array.from({ length: 300 }, (_, line) => `${name} ${line}`).join("\n")),
    rerun: ({ id, checks }) =>
      Effect.sync(() => {
        change(id, { checks: checks.map((check) => ({ ...check, state: "pending" as const })) })
      }),
    review: ({ id }, verdict) =>
      Effect.sync(() => change(id, { review: verdict === "approve" ? "approved" : "changes" })),
    merge: ({ id, head }) =>
      pulls.find((one) => one.id === id)?.head === head
        ? Effect.sync(() => change(id, { state: "merged" }))
        : Effect.fail(Failure.of("Its branch moved.")),
    moveOnto: ({ id }, base) =>
      id === "acme:stuck"
        ? Effect.fail(Failure.of("It is locked."))
        : Effect.sync(() => change(id, { base })),
    create: () => Effect.sync(() => pull("new")),
  }
}

const connected = Effect.fnUntraced(function* (pulls: Array<PullRequest>) {
  const ask = yield* RpcTest.makeClient(pullRequests.rpcs)
  yield* Contracts.use((contracts) => contracts.provide(PullRequestSources, service(pulls)))
  yield* ask.RefreshPullRequests()
  return ask
})
const plugin = answers().pipe(Layer.provideMerge(pluginServices("pull-requests")))

describe("pull requests, for scripts and agents", () => {
  it.effect("say what happened since they were last read", () => {
    const { layer, events } = recordAutomation()
    const pulls = [pull("a", { mine: true })]
    return Effect.gen(function* () {
      const ask = yield* connected(pulls)
      const failed = { name: "test", state: "failed", url: null } as const
      pulls[0] = pull("a", { mine: true, checks: [failed] })
      pulls.push(pull("new", { createdAt: Date.now(), updatedAt: Date.now(), reviewAsked: true }))
      // One that is old, and was not listed before.
      pulls.push(
        pull("old", { createdAt: -1e9, updatedAt: -1e9, reviewAsked: true, checks: [failed] }),
      )
      yield* ask.RefreshPullRequests()
      pulls[0] = pull("a", { state: "merged" })
      yield* ask.RefreshPullRequests()
      assert.deepStrictEqual(
        events.map(({ event, title }) => [event, title]),
        [
          ["checksFailed", "api#a a"],
          ["opened", "api#new new"],
          ["reviewAsked", "api#new new"],
          ["merged", "api#a a"],
        ],
      )
    }).pipe(
      Effect.scoped,
      Effect.provide(
        answers().pipe(
          Layer.provideMerge(layer),
          Layer.provideMerge(pluginServices("pull-requests")),
        ),
      ),
    )
  })
})

describe("the pull requests", () => {
  it.effect("are told whole to Claude, with the branch to work on", () =>
    Effect.gen(function* () {
      const repository = "https://acme.test/acme/api"
      yield* connected([
        pull("a", { repository }),
        pull("forked", { repository, fork: true, conflicts: true }),
        pull("over", { repository, state: "merged" }),
      ])
      const [store] = yield* Contracts.use((contracts) => contracts.sources(storeContract))
      if (store === undefined) return assert.fail("It serves no store.")
      const { checkout, values } = yield* store.find("acme:a")
      assert.deepStrictEqual(checkout, { remote: repository, branch: "a" })
      assert.strictEqual(values.stage, "ready")
      assert.isNull((yield* store.find("acme:forked")).checkout.branch)
      assert.include(yield* store.tell("acme:a"), "From a into main, by ada")
      // Its branch is removed once it is merged.
      assert.isNull((yield* store.find("acme:over")).checkout.branch)
      const forked = yield* store.tell("acme:forked")
      assert.include(forked, "Its code is not in this folder")
      assert.include(forked, "Not merged yet because: conflicts")
      for (const kind of Object.values(pullRequests.events)) {
        assert.strictEqual("store" in kind ? kind.store : null, store.id)
      }
    }).pipe(Effect.scoped, Effect.provide(plugin)),
  )

  it.effect("are merged from the lowest of a stack, never one that is blocked", () =>
    Effect.gen(function* () {
      const ask = yield* connected([pull("low"), pull("top", { base: "low" })])
      const merge = (id: string, head = "c0ffee") =>
        ask.MergePullRequest({ id, head, moveChildren: true })
      const stacked = yield* Effect.flip(merge("acme:top"))
      assert.deepInclude(stacked.reason, { key: "pullRequests.blockNotLowest" })
      const moved = yield* Effect.flip(merge("acme:low", "another"))
      assert.deepInclude(moved.reason, { key: "pullRequests.hasMoved" })

      yield* merge("acme:low")
      yield* merge("acme:top")
      const { pulls } = yield* ask.ListPullRequests()
      assert.deepStrictEqual(
        pulls.map(({ state, base }) => [state, base]),
        [
          ["merged", "main"],
          ["merged", "main"],
        ],
      )
    }).pipe(Effect.scoped, Effect.provide(plugin)),
  )

  it.effect("are merged even when one stacked on them cannot be moved", () =>
    Effect.gen(function* () {
      const ask = yield* connected([
        pull("low"),
        pull("stuck", { base: "low" }),
        pull("top", { base: "low" }),
      ])
      const unmoved = yield* ask.MergePullRequest({
        ...{ id: "acme:low", head: "c0ffee", moveChildren: true },
      })
      assert.deepStrictEqual(
        unmoved.map(({ key }) => key),
        ["api#stuck"],
      )
      const { pulls } = yield* ask.ListPullRequests()
      assert.strictEqual(pulls.find(({ title }) => title === "top")?.base, "main")
    }).pipe(Effect.scoped, Effect.provide(plugin)),
  )

  it.effect("are reviewed, with words when there is something to say", () =>
    Effect.gen(function* () {
      const ask = yield* connected([pull("a", { review: "required" })])
      yield* Effect.flip(ask.ReviewPullRequest({ id: "acme:a", verdict: "changes", body: " " }))
      yield* ask.ReviewPullRequest({ id: "acme:a", verdict: "approve", body: "" })
      assert.strictEqual((yield* ask.ReadPullRequest({ id: "acme:a" })).pull.review, "approved")
    }).pipe(Effect.scoped, Effect.provide(plugin)),
  )
})

describe("the checks of a pull request", () => {
  const failed = { name: "test", state: "failed", url: null } as const
  it.effect("give the end of their log, and run again when they failed", () =>
    Effect.gen(function* () {
      const ask = yield* connected([
        pull("a", { checks: [{ ...failed, run: "1/2" }] }),
        // Its source has no way to run it again.
        pull("b", { checks: [failed] }),
      ])
      const log = (yield* ask.ReadCheckLog({ id: "acme:a", run: "1/2" }))?.split("\n")
      assert.strictEqual(log?.length, 200)
      assert.strictEqual(log?.at(-1), "test 299")
      assert.isNull(yield* ask.ReadCheckLog({ id: "acme:a", run: "unknown" }))
      yield* ask.RerunChecks({ id: "acme:a" })
      const { pulls } = yield* ask.ListPullRequests()
      assert.strictEqual(pulls.find(({ id }) => id === "acme:a")?.checks[0]?.state, "pending")
      yield* Effect.flip(ask.RerunChecks({ id: "acme:b" }))
    }).pipe(Effect.scoped, Effect.provide(plugin)),
  )
})
