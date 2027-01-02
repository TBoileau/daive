import { literal } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { Contracts, storeContract, subjectContract } from "@daive/sdk/server"
import { pluginServices } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { RpcTest } from "effect/rpc"
import type { Issue } from "../shared/issue.ts"
import { issues } from "../shared/plugin.ts"
import { type IssueSource, IssueSources } from "./contract.ts"
import { answers } from "./index.ts"

const draft = { title: "Write it down", body: "", priority: 0, mine: true } as const

const linked = (key: string) => ({
  id: `acme:${key}`,
  key,
  title: key,
  over: false,
  url: `https://acme.test/${key}`,
})

/** A service with one issue, that may stop answering. */
const makeService = () => {
  const started = { id: "s2", name: "Doing", type: "started" } as const
  const issue: Issue = {
    ...draft,
    id: "acme:1",
    source: "acme",
    target: "acme:api",
    key: "API-1",
    title: "From the service",
    state: { id: "s1", name: "Ready", type: "todo" },
    assignee: null,
    labels: [],
    url: null,
    createdAt: 1,
    updatedAt: 1,
    extras: [{ label: literal("Cycle"), value: "12", url: null }],
  }
  let held = issue
  let down = false
  const whenUp = <A>(value: () => A) =>
    Effect.suspend(() => (down ? Effect.fail(Failure.of("No answer.")) : Effect.sync(value)))
  const source: IssueSource = {
    id: "acme",
    name: literal("Acme"),
    list: whenUp(() => [held]),
    targets: whenUp(() => [
      { id: "acme:api", name: "API", states: [issue.state, started], priorities: false },
    ]),
    comments: () => whenUp(() => []),
    links: () =>
      whenUp(() => ({ blockedBy: [linked("API-2")], blocks: [], pullRequests: [linked("api#3")] })),
    create: () => whenUp(() => held),
    update: (_issue, patch) =>
      whenUp(() => {
        held = patch.state === started.id ? { ...held, state: started } : held
        return held
      }),
    comment: () => whenUp(() => undefined),
  }
  return {
    source,
    stop: () => {
      down = true
    },
  }
}

const client = RpcTest.makeClient(issues.rpcs)
const plugin = (options: { createIn?: string } = {}) =>
  answers(options).pipe(Layer.provideMerge(pluginServices("issues")))

describe("the issues", () => {
  it.effect("are notes of mine when nothing is connected", () =>
    Effect.gen(function* () {
      const ask = yield* client
      const { chosen } = yield* ask.ListTargets()
      const note = yield* ask.CreateIssue({ target: chosen, draft })
      assert.strictEqual(note.key, "NOTE-1")
      yield* ask.CommentIssue({ id: note.id, body: "Soon" })
      yield* ask.MoveIssue({ id: note.id, to: "started" })
      yield* ask.UpdateIssue({ id: note.id, patch: { title: "Written" } })
      const read = yield* ask.ReadIssue({ id: note.id })
      assert.strictEqual(read.issue.title, "Written")
      // Notes of mine are tied to nothing, and do not pretend to know.
      assert.isNull(yield* ask.ReadLinks({ id: note.id }))
      assert.strictEqual(read.issue.state.type, "started")
      assert.deepStrictEqual(
        read.live?.comments.map(({ body }) => body),
        ["Soon"],
      )
      yield* ask.RefreshIssues()
      assert.lengthOf((yield* ask.ListIssues()).issues, 1)
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )

  it.effect("come from a connector too, and stay when it stops answering", () =>
    Effect.gen(function* () {
      const ask = yield* client
      const service = makeService()
      yield* Contracts.use((contracts) => contracts.provide(IssueSources, service.source))
      yield* ask.RefreshIssues()
      yield* ask.MoveIssue({ id: "acme:1", to: "started" })
      const links = yield* ask.ReadLinks({ id: "acme:1" })
      assert.strictEqual(links?.blockedBy?.[0]?.key, "API-2")

      service.stop()
      yield* ask.RefreshIssues()
      const { issues: all, sources } = yield* ask.ListIssues()
      assert.deepStrictEqual(
        all.map(({ key, state }) => [key, state.name]),
        [["API-1", "Doing"]],
      )
      assert.deepStrictEqual(
        sources.find(({ id }) => id === "acme")?.problem,
        literal("No answer."),
      )
      const read = yield* ask.ReadIssue({ id: "acme:1" })
      assert.isNull(read.live)
      assert.strictEqual(read.issue.extras[0]?.value, "12")
      const refused = yield* Effect.flip(ask.MoveIssue({ id: "acme:1", to: "todo" }))
      assert.deepStrictEqual(refused.reason, literal("No answer."))
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )

  it.effect("say what a space can be about, and what they are tied to", () =>
    Effect.gen(function* () {
      const ask = yield* client
      const { source } = makeService()
      const like = (yield* source.list)[0] as Issue
      const url = "https://acme.test/API-1"
      const all: ReadonlyArray<Issue> = [
        {
          ...like,
          url,
          project: "Shop",
          milestone: "Beta",
          pullRequests: ["https://acme.test/pull/3"],
        },
        { ...like, id: "acme:2", project: "Reports", milestone: "Beta", closed: ["milestone"] },
        { ...like, id: "acme:3", milestone: "Beta" },
      ]
      yield* Contracts.use((contracts) =>
        contracts.provide(IssueSources, { ...source, list: Effect.succeed(all) }),
      )
      yield* ask.RefreshIssues()
      const kinds = yield* Contracts.use((contracts) => contracts.sources(subjectContract))
      const found = Effect.fnUntraced(function* (kind: string) {
        const some = yield* kinds.find(({ id }) => id === kind)?.all ?? Effect.succeed([])
        return some.map(({ name, detail, over }) => [name, detail, over])
      })
      // The same name in two projects is two milestones, and one of them is over.
      assert.sameDeepMembers(yield* found("issues.milestone"), [
        ["Beta", "Shop", false],
        ["Beta", "Reports", true],
        ["Beta", "api", false],
      ])
      assert.sameDeepMembers(yield* found("issues.project"), [
        ["Shop", null, false],
        ["Reports", null, false],
      ])
      const [store] = yield* Contracts.use((contracts) => contracts.sources(storeContract))
      if (store === undefined) return assert.fail("It serves no store.")
      const first = yield* store.find("acme:1")
      assert.deepInclude(first, { url, links: ["https://acme.test/pull/3"] })
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )

  it.effect("are created where the project says", () =>
    Effect.gen(function* () {
      const ask = yield* client
      assert.deepInclude(yield* ask.ListTargets(), { chosen: "acme:api", fixed: true })
      yield* Effect.flip(ask.ChooseTarget({ target: "notes:notes" }))
    }).pipe(Effect.scoped, Effect.provide(plugin({ createIn: "acme:api" }))),
  )
})
