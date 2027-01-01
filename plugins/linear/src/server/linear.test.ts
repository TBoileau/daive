import { type IssueSource, IssueSources } from "@daive/plugin-issues/contract"
import { literal } from "@daive/sdk/i18n"
import { Contracts } from "@daive/sdk/server"
import { pluginServices } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Stream } from "effect"
import { RpcTest } from "effect/rpc"
import { FAKE_API_KEY, FAKE_CLIENT_ID, makeFakeLinear } from "../fake/index.ts"
import { linear } from "../shared/plugin.ts"
import { answers } from "./index.ts"

/** The plugin against a simulated Linear. */
const started = Effect.gen(function* () {
  const fake = yield* makeFakeLinear()
  const services = yield* Layer.build(
    answers({ clientId: FAKE_CLIENT_ID, url: fake.url }).pipe(
      Layer.provideMerge(pluginServices("linear")),
    ),
  )
  const ask = yield* Effect.provide(RpcTest.makeClient(linear.rpcs), services)
  const source = Contracts.use((contracts) =>
    contracts.changes(IssueSources).pipe(Stream.flatMap(Stream.fromIterable), Stream.runHead),
  ).pipe(Effect.provide(services))
  return { fake, ask, source }
})

/** What the browser does on Linear: I say yes, and it gives what comes back to Daive. */
const consent = Effect.fnUntraced(function* (page: string) {
  const html = yield* Effect.promise(() => fetch(page).then((answer) => answer.text()))
  const back = new URL(/href="([^"]+)"/.exec(html)?.[1]?.replaceAll("&amp;", "&") ?? "")
  const { code = "", state = "" } = Object.fromEntries(back.searchParams)
  return { back, code, state }
})

describe("the connection to Linear", () => {
  it.live("is signed in there, by an app that has no secret", () =>
    Effect.gen(function* () {
      const { ask } = yield* started
      const { back, code, state } = yield* consent(yield* ask.StartSignIn({ port: 8100 }))
      assert.strictEqual(back.origin + back.pathname, "http://127.0.0.1:8100/linear/callback")
      const forged = yield* Effect.flip(ask.FinishSignIn({ code, state: "forged" }))
      assert.include(forged.message, "not started here")
      yield* ask.FinishSignIn({ code, state })
      const { account } = yield* ask.ReadConnection()
      assert.deepStrictEqual(account, { id: "u-ada", name: "ada", space: "Acme" })
      // The same answer a second time is worth nothing.
      yield* Effect.flip(ask.FinishSignIn({ code, state }))
    }).pipe(Effect.scoped),
  )

  it.live("takes an API key instead, and says when Linear refuses it", () =>
    Effect.gen(function* () {
      const { ask } = yield* started
      const refused = yield* Effect.flip(ask.ConnectWithToken({ token: "nope" }))
      assert.include(refused.message, "refused")
      yield* ask.ConnectWithToken({ token: FAKE_API_KEY })
      assert.strictEqual((yield* ask.ReadConnection()).account?.name, "ada")
    }).pipe(Effect.scoped),
  )
})

describe("the issues of Linear", () => {
  const connected = Effect.gen(function* () {
    const { ask, fake, source } = yield* started
    yield* ask.ConnectWithToken({ token: FAKE_API_KEY })
    const found: IssueSource = yield* Effect.flatMap(source, Effect.fromOption)
    return { ask, fake, source: found }
  })

  it.live("come whole, page after page", () =>
    Effect.gen(function* () {
      const { fake, source } = yield* connected
      const issues = yield* source.list
      assert.lengthOf(issues, fake.issues.length)
      const [first] = issues
      assert.deepInclude(first, {
        id: "linear:i-1",
        target: "linear:SHOP",
        key: "SHOP-101",
        mine: true,
        priority: 1,
        labels: ["Bug", "Checkout"],
      })
      assert.strictEqual(first?.state.type, "started")
      assert.deepStrictEqual(
        first?.extras.map(({ value }) => value),
        ["14", "Smoother checkout", "3"],
      )
    }).pipe(Effect.scoped),
  )

  it.live("are created, changed and commented there", () =>
    Effect.gen(function* () {
      const { fake, source } = yield* connected
      const created = yield* source.create("linear:DATA", {
        title: "New",
        body: "Text",
        priority: 2,
        mine: true,
      })
      assert.strictEqual(fake.issues[0]?.title, "New")
      const [, data] = yield* source.targets
      const done = data?.states.find(({ type }) => type === "done")
      const changed = yield* source.update(created, { state: done?.id ?? "", mine: false })
      assert.strictEqual(changed.state.name, "Done")
      assert.isNull(fake.issues[0]?.assignee)
      yield* source.comment(changed, "Done here")
      const comments = yield* source.comments(changed)
      assert.deepStrictEqual(
        comments.map(({ author, body }) => [author, body]),
        [["ada", "Done here"]],
      )
    }).pipe(Effect.scoped),
  )

  it.live("stop coming when Linear takes the access back, and it says so", () =>
    Effect.gen(function* () {
      const { fake, source } = yield* connected
      fake.revoke()
      const { reason } = yield* Effect.flip(source.list)
      assert.deepStrictEqual(
        reason,
        literal("Linear refused the sign-in: connect it again on the Plugins page."),
      )
    }).pipe(Effect.scoped),
  )
})
