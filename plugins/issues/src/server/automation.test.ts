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
      yield* act("comment", { id, body: "Done" })
      yield* act("move", { id, to: "done" })
      assert.deepStrictEqual(
        events.map(({ event }) => event),
        ["created", "moved"],
      )
      const { live } = yield* ask.ReadIssue({ id })
      assert.strictEqual(live?.comments[0]?.body, "Done")
    }).pipe(
      Effect.scoped,
      Effect.provide(
        answers({}).pipe(Layer.provideMerge(layer), Layer.provideMerge(pluginServices("issues"))),
      ),
    )
  })
})
