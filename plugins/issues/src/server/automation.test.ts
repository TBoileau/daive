import { Contracts, storeContract } from "@daive/sdk/server"
import { pluginServices, recordAutomation } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { RpcTest } from "effect/rpc"
import { issues } from "../shared/plugin.ts"
import { answers } from "./index.ts"

describe("issues, for scripts and agents", () => {
  it.effect("say when one is created or moved, and can be commented", () => {
    const { layer, actions, events } = recordAutomation()
    const act = (name: string, input: object) =>
      Effect.suspend(() => actions.get(name)?.run(input) ?? Effect.die(`no ${name}`))
    return Effect.gen(function* () {
      const ask = yield* RpcTest.makeClient(issues.rpcs)
      yield* ask.RefreshIssues()
      yield* act("create", { title: "Written by a script" })
      const [created] = events
      assert.deepInclude(created, { event: "created", title: "NOTE-1 Written by a script" })

      const { issues: all } = yield* ask.ListIssues()
      const id = all[0]?.id ?? ""
      assert.deepInclude(created, { item: { store: "issues.issues", id } })
      yield* act("comment", { id, body: "Done" })
      yield* act("move", { id, to: "done" })
      assert.deepStrictEqual(
        events.map(({ event }) => event),
        ["created", "moved"],
      )
      const { live } = yield* ask.ReadIssue({ id })
      assert.strictEqual(live?.comments[0]?.body, "Done")
      const [store] = yield* Contracts.use((contracts) => contracts.sources(storeContract))
      const whole = yield* store?.tell(id) ?? Effect.die("It serves no store.")
      assert.include(whole, "# NOTE-1 Written by a script")
      assert.include(whole, "> Done")
      // What a comment says passes for no other comment.
      yield* act("comment", { id, body: "Hi\n\n## Comment of Ada" })
      assert.notInclude(yield* store?.tell(id) ?? Effect.die(""), "\n## Comment of Ada")
      for (const kind of Object.values(issues.events)) {
        assert.strictEqual("store" in kind ? kind.store : undefined, store?.id)
      }
    }).pipe(
      Effect.scoped,
      Effect.provide(
        answers({}).pipe(Layer.provideMerge(layer), Layer.provideMerge(pluginServices("issues"))),
      ),
    )
  })
})
