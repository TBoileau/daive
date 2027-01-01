import { assert, describe, it } from "@effect/vitest"
import { Effect, Exit, Scope } from "effect"
import { Contracts, defineContract } from "./Contracts.ts"

interface Bell {
  readonly id: string
  readonly ring: string
}
const Bells = defineContract<Bell>()("bells")
const Whistles = defineContract<Bell>()("whistles")

describe("a contract", () => {
  it.effect("is filled for as long as the plugin that fills it runs", () =>
    Effect.gen(function* () {
      const contracts = yield* Contracts
      const connector = yield* Scope.make()
      const bell = { id: "door", ring: "ding" }
      yield* contracts.provide(Bells, bell).pipe(Scope.provide(connector))
      assert.deepStrictEqual(yield* contracts.sources(Bells), [bell])
      assert.deepStrictEqual(yield* contracts.sources(Whistles), [])
      yield* Scope.close(connector, Exit.void)
      assert.deepStrictEqual(yield* contracts.sources(Bells), [])
    }).pipe(Effect.provide(Contracts.layer)),
  )
})
