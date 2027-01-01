import { IssueSources } from "@daive/plugin-issues/contract"
import { PullRequestSources } from "@daive/plugin-pull-requests/contract"
import { type Contract, Contracts } from "@daive/sdk/server"
import { fixedSettings, pluginServices } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Schedule, Stream } from "effect"
import { RpcTest } from "effect/rpc"
import { FAKE_CLIENT_ID, FAKE_TOKEN, makeFakeGitHub } from "../fake/index.ts"
import { github } from "../shared/plugin.ts"
import { answers } from "./index.ts"

/** The plugin against a simulated GitHub. */
const started = Effect.gen(function* () {
  const fake = yield* makeFakeGitHub()
  const services = yield* Layer.build(
    answers({ clientId: FAKE_CLIENT_ID, url: fake.url }).pipe(
      Layer.provideMerge(fixedSettings({ repositories: "acme/shop, acme/reports" })),
      Layer.provideMerge(pluginServices("github")),
    ),
  )
  const ask = yield* Effect.provide(RpcTest.makeClient(github.rpcs), services)
  const sourceOf = <A extends { readonly id: string }>(contract: Contract<A>) =>
    Contracts.use((contracts) =>
      contracts.changes(contract).pipe(Stream.flatMap(Stream.fromIterable), Stream.runHead),
    ).pipe(Effect.provide(services), Effect.flatMap(Effect.fromOption))
  return { fake, ask, sourceOf }
})

const connected = Effect.gen(function* () {
  const { ask, fake, sourceOf } = yield* started
  yield* ask.ConnectWithToken({ token: FAKE_TOKEN })
  return {
    fake,
    pulls: yield* sourceOf(PullRequestSources),
    issues: yield* sourceOf(IssueSources),
  }
})

describe("the connection to GitHub", () => {
  it.live("waits for the person to type a code there", () =>
    Effect.gen(function* () {
      const { ask } = yield* started
      yield* ask.StartSignIn()
      const { waiting, account } = yield* ask.ReadConnection()
      assert.isNull(account)
      yield* Effect.promise(() => fetch(`${waiting?.url}?code=${waiting?.code}`))
      const after = yield* ask.ReadConnection().pipe(
        Effect.repeat({
          until: (now) => now.account !== null,
          schedule: Schedule.spaced("50 millis"),
        }),
        Effect.timeout("3 seconds"),
      )
      assert.deepStrictEqual(after.account, { id: "U-ada", name: "ada", space: null })
      assert.isNull(after.waiting)
    }).pipe(Effect.scoped),
  )

  it.live("takes a token instead, and says when GitHub refuses it", () =>
    Effect.gen(function* () {
      const { ask } = yield* started
      const { message } = yield* Effect.flip(ask.ConnectWithToken({ token: "nope" }))
      assert.include(message, "refused")
      yield* ask.ConnectWithToken({ token: FAKE_TOKEN })
      assert.strictEqual((yield* ask.ReadConnection()).account?.name, "ada")
    }).pipe(Effect.scoped),
  )
})

describe("the pull requests of GitHub", () => {
  it.live("come with what their rules need", () =>
    Effect.gen(function* () {
      const { pulls } = yield* connected
      const all = yield* pulls.list
      assert.lengthOf(all, 7)
      const byKey = (key: string) => all.find((pull) => pull.key === key)
      assert.deepInclude(byKey("shop#41"), {
        id: "github:PR-41",
        place: "github:acme/shop",
        mine: false,
        reviewAsked: true,
        review: "required",
        conflicts: false,
        branch: "keep-discount",
      })
      assert.deepStrictEqual(
        byKey("shop#39")?.checks.map(({ state }) => state),
        ["passed", "failed", "passed"],
      )
      assert.strictEqual(byKey("reports#12")?.conflicts, true)
    }).pipe(Effect.scoped),
  )

  it.live("are read, commented, reviewed and merged there", () =>
    Effect.gen(function* () {
      const { pulls } = yield* connected
      const all = yield* pulls.list
      const [asked, mine] = ["shop#41", "shop#42"].map((key) => all.find((one) => one.key === key))
      if (asked === undefined || mine === undefined) return assert.fail("The world changed.")
      const files = yield* pulls.files(asked)
      assert.include(files[0]?.patch, "checkDiscount")
      yield* pulls.comment(asked, "Nice")
      const reviewed = yield* pulls.review(asked, "approve", "")
      assert.deepInclude(reviewed, { review: "approved", reviewAsked: false })
      const comments = yield* pulls.comments(asked)
      assert.deepStrictEqual(
        comments.map(({ author, where, verdict }) => [author, where, verdict]),
        [
          ["alan", null, null],
          ["grace", "src/cart/storage.ts:17", null],
          ["ada", null, null],
          ["ada", null, "approved"],
        ],
      )

      yield* Effect.flip(pulls.merge({ ...mine, head: "an older one" }, "squash"))
      assert.strictEqual((yield* pulls.merge(mine, "squash")).state, "merged")
    }).pipe(Effect.scoped),
  )

  it.live("are opened from a branch", () =>
    Effect.gen(function* () {
      const { pulls, fake } = yield* connected
      const [shop] = yield* pulls.places
      assert.isTrue(shop?.branches.includes("faster-search"))
      const draft = {
        title: "New",
        body: "",
        branch: "faster-search",
        base: "main",
        draft: true,
      }
      const created = yield* pulls.create(shop?.id ?? "", draft)
      assert.deepInclude(created, { title: "New", draft: true, mine: true })
      assert.strictEqual(fake.pulls[0]?.headRefName, "faster-search")
    }).pipe(Effect.scoped),
  )
})

describe("the issues of GitHub", () => {
  it.live("are created, changed and commented there", () =>
    Effect.gen(function* () {
      const { issues } = yield* connected
      const first = (yield* issues.list).find(({ key }) => key === "shop#36")
      assert.deepInclude(first, { mine: true, labels: ["build"] })
      assert.strictEqual(first?.extras[0]?.value, "Spring cleaning")

      const created = yield* issues.create("github:acme/reports", {
        title: "New",
        body: "",
        priority: 0,
        mine: false,
      })
      const changed = yield* issues.update(created, {
        title: "Newer",
        state: "NOT_PLANNED",
        mine: true,
      })
      assert.deepInclude(changed, { title: "Newer", mine: true })
      assert.strictEqual(changed.state.type, "canceled")
      yield* issues.comment(changed, "Not now")
      assert.strictEqual((yield* issues.comments(changed))[0]?.body, "Not now")
    }).pipe(Effect.scoped),
  )
})
