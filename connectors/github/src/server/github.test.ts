import { IssueSources } from "@daive/plugin-issues/contract"
import { PullRequestSources } from "@daive/plugin-pull-requests/contract"
import { type Contract, Contracts, referenceContract } from "@daive/sdk/server"
import { fixedSettings, pluginServices } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Option, Redacted, Schedule, Stream } from "effect"
import { RpcTest } from "effect/rpc"
import { FAKE_CLIENT_ID, FAKE_CLIENT_SECRET, FAKE_TOKEN, makeFakeGitHub } from "../fake/index.ts"
import { github } from "../shared/plugin.ts"
import { answers } from "./index.ts"

/** The plugin against a simulated GitHub. */
const startedWith = Effect.fnUntraced(function* (chosen: Readonly<Record<string, unknown>>) {
  const fake = yield* makeFakeGitHub()
  const services = yield* Layer.build(
    answers().pipe(
      Layer.provideMerge(
        fixedSettings({
          clientId: FAKE_CLIENT_ID,
          url: fake.url,
          repositories: ["acme/shop", "acme/reports"],
          ...chosen,
        }),
      ),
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
const started = startedWith({})

const connected = Effect.gen(function* () {
  const { ask, fake, sourceOf } = yield* started
  yield* ask.ConnectWithToken({ token: FAKE_TOKEN })
  return {
    fake,
    pulls: yield* sourceOf(PullRequestSources),
    issues: yield* sourceOf(IssueSources),
    people: yield* sourceOf(referenceContract),
  }
})

describe("the connection to GitHub", () => {
  it.live("waits for the person to type a code there", () =>
    Effect.gen(function* () {
      const { ask } = yield* started
      assert.isNull(yield* ask.StartSignIn({ port: 8100 }))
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

  it.live("is signed in on a page of GitHub when the secret of the app is known", () =>
    Effect.gen(function* () {
      const { ask } = yield* startedWith({ clientSecret: Redacted.make(FAKE_CLIENT_SECRET) })
      const page = yield* ask.StartSignIn({ port: 8100 })
      const html = yield* Effect.promise(() => fetch(page ?? "").then((answer) => answer.text()))
      const back = new URL(/href="([^"]+)"/.exec(html)?.[1]?.replaceAll("&amp;", "&") ?? "")
      assert.strictEqual(back.origin + back.pathname, "http://127.0.0.1:8100/github/callback")
      const { code = "", state = "" } = Object.fromEntries(back.searchParams)
      yield* ask.FinishSignIn({ code, state })
      assert.strictEqual((yield* ask.ReadConnection()).account?.name, "ada")
    }).pipe(Effect.scoped),
  )

  it.live("brings only what I want of it", () =>
    Effect.gen(function* () {
      const { ask, sourceOf } = yield* startedWith({ issues: false, over: 0 })
      yield* ask.ConnectWithToken({ token: FAKE_TOKEN })
      const pulls = yield* sourceOf(PullRequestSources)
      assert.isTrue((yield* pulls.list).every(({ state }) => state === "open"))
      const issues = yield* sourceOf(IssueSources).pipe(Effect.timeoutOption("200 millis"))
      assert.isTrue(Option.isNone(issues))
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

      const about = comments.find(({ where }) => where !== null)
      assert.match(about?.code ?? "", /checkDiscount\(code, lines\)$/)
      yield* pulls.reply?.(asked, about?.id ?? "", "It is") ?? Effect.void
      const answer = (yield* pulls.comments(asked)).find(({ body }) => body === "It is")
      assert.strictEqual(answer?.replyTo, about?.id)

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

describe("the checks of GitHub", () => {
  it.live("give the log of one that failed, and run again", () =>
    Effect.gen(function* () {
      const { pulls } = yield* connected
      const read = Effect.map(pulls.list, (all) => all.find(({ key }) => key === "shop#39"))
      const pull = yield* read
      const failed = pull?.checks.find(({ state }) => state === "failed")
      if (pull === undefined || failed === undefined || !pulls.log || !pulls.rerun) {
        return assert.fail("no check that failed")
      }
      const log = yield* pulls.log(pull, failed)
      assert.match(log, /^pnpm test\n/)
      assert.include(log, " FAIL  src/payment/giftCard.test.ts")
      yield* pulls.rerun(pull, [failed])
      assert.deepStrictEqual(
        (yield* read)?.checks.map(({ state }) => state),
        ["passed", "pending", "passed"],
      )
    }).pipe(Effect.scoped),
  )
})

describe("the issues of GitHub", () => {
  it.live("say what blocks them, what they block and their pull requests", () =>
    Effect.gen(function* () {
      const { issues } = yield* connected
      const all = yield* issues.list
      const linksOf = Effect.fnUntraced(function* (key: string) {
        const issue = all.find((one) => one.key === key)
        if (issue === undefined || issues.links === undefined) return assert.fail("no links")
        const { blockedBy, blocks, pullRequests } = yield* issues.links(issue)
        return [blockedBy, blocks, pullRequests].map((some) => some?.map(({ key }) => key).sort())
      })
      assert.strictEqual(all.find(({ key }) => key === "shop#36")?.milestone, "Spring cleaning")
      // Those of its list, for what follows it without opening it.
      assert.deepStrictEqual(
        all.find(({ key }) => key === "shop#36")?.pullRequests?.map((url) => new URL(url).pathname),
        ["/acme/shop/pull/43"],
      )
      assert.deepStrictEqual(yield* linksOf("shop#36"), [["shop#35", "shop#37"], [], ["shop#43"]])
      assert.deepStrictEqual(yield* linksOf("shop#37"), [[], ["shop#36"], []])
    }).pipe(Effect.scoped),
  )

  it.live("are of people who can be named, each once", () =>
    Effect.gen(function* () {
      const { people } = yield* connected
      assert.deepStrictEqual(
        (yield* people.all).map(({ id }) => id),
        ["ada", "grace", "alan"],
      )
    }).pipe(Effect.scoped),
  )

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
