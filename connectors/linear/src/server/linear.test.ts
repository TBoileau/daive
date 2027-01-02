import { type IssueSource, IssueSources } from "@daive/plugin-issues/contract"
import { literal } from "@daive/sdk/i18n"
import { Contracts, referenceContract } from "@daive/sdk/server"
import { fixedSettings, pluginServices } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Redacted, Stream } from "effect"
import { RpcTest } from "effect/rpc"
import { FAKE_API_KEY, FAKE_CLIENT_ID, FAKE_CLIENT_SECRET, makeFakeLinear } from "../fake/index.ts"
import { linear } from "../shared/plugin.ts"
import { answers } from "./index.ts"

/** The plugin against a simulated Linear. */
const startedWith = Effect.fnUntraced(function* (chosen: Readonly<Record<string, unknown>>) {
  const fake = yield* makeFakeLinear()
  const services = yield* Layer.build(
    answers().pipe(
      Layer.provideMerge(fixedSettings({ clientId: FAKE_CLIENT_ID, url: fake.url, ...chosen })),
      Layer.provideMerge(pluginServices("linear")),
    ),
  )
  const ask = yield* Effect.provide(RpcTest.makeClient(linear.rpcs), services)
  const source = Contracts.use((contracts) =>
    contracts.changes(IssueSources).pipe(Stream.flatMap(Stream.fromIterable), Stream.runHead),
  ).pipe(Effect.provide(services))
  const people = Contracts.use((contracts) =>
    contracts.changes(referenceContract).pipe(Stream.flatMap(Stream.fromIterable), Stream.runHead),
  ).pipe(
    Effect.provide(services),
    Effect.flatMap(Effect.fromOption),
    Effect.flatMap(({ all }) => all),
  )
  return { fake, ask, source, people }
})
const started = startedWith({})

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
      const { back, code, state } = yield* consent((yield* ask.StartSignIn({ port: 8100 })) ?? "")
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

  it.live("is signed in by an app that has one, with the right one alone", () =>
    Effect.gen(function* () {
      const signIn = Effect.fnUntraced(function* (secret: string) {
        const { ask } = yield* startedWith({ clientSecret: Redacted.make(secret) })
        const { code, state } = yield* consent((yield* ask.StartSignIn({ port: 8100 })) ?? "")
        yield* ask.FinishSignIn({ code, state })
        return (yield* ask.ReadConnection()).account?.name
      })
      assert.strictEqual(yield* signIn(FAKE_CLIENT_SECRET), "ada")
      yield* Effect.flip(signIn("another"))
    }).pipe(Effect.scoped),
  )

  it.live("cannot be signed in without an app, and says so", () =>
    Effect.gen(function* () {
      const { ask } = yield* startedWith({ clientId: "" })
      assert.isFalse((yield* ask.ReadConnection()).canSignIn)
      const { message } = yield* Effect.flip(ask.StartSignIn({ port: 8100 }))
      assert.include(message, "client ID")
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
    const { ask, fake, source, people } = yield* started
    yield* ask.ConnectWithToken({ token: FAKE_API_KEY })
    const found: IssueSource = yield* Effect.flatMap(source, Effect.fromOption)
    return { ask, fake, people, source: found }
  })

  it.live("are of people who can be named", () =>
    Effect.gen(function* () {
      const { people } = yield* connected
      assert.include(
        (yield* people).map(({ id }) => id),
        "ada",
      )
    }).pipe(Effect.scoped),
  )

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
      // The thread attached beside it is no pull request.
      assert.deepStrictEqual(first?.pullRequests, ["https://github.com/acme/shop/pull/41"])
      assert.deepStrictEqual(
        first?.extras.map(({ value }) => value),
        ["14", "Smoother checkout", "Beta", "3"],
      )
    }).pipe(Effect.scoped),
  )

  it.live("say what blocks them, what they block and their pull requests", () =>
    Effect.gen(function* () {
      const { source } = yield* connected
      const first = (yield* source.list).find(({ key }) => key === "SHOP-101")
      if (first === undefined || source.links === undefined) return assert.fail("no links")
      assert.strictEqual(first.milestone, "Beta")
      const { blocks, blockedBy, pullRequests } = yield* source.links(first)
      assert.deepStrictEqual(
        [blocks, blockedBy, pullRequests].map((some) => some?.map(({ key, over }) => [key, over])),
        [
          [
            ["SHOP-102", false],
            ["SHOP-104", false],
          ],
          [["SHOP-106", true]],
          [["shop#41", false]],
        ],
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
        literal("Linear refused the sign-in: connect it again in Settings."),
      )
    }).pipe(Effect.scoped),
  )
})
