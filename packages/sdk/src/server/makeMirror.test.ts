import { assert, describe, it } from "@effect/vitest"
import { Deferred, Effect, Fiber, Schema } from "effect"
import { literal } from "../i18n/index.ts"
import { Failure } from "../plugin/index.ts"
import { pluginServices } from "../testing/index.ts"
import { Contracts, defineContract } from "./Contracts.ts"
import { listParts, type Mirrored, makeMirror, type Renewal } from "./makeMirror.ts"

const Item = Schema.Struct({ id: Schema.String, title: Schema.String })
type Item = typeof Item.Type
const Sources = defineContract<Mirrored<Item>>()("test.source")

const setup = Effect.fnUntraced(function* (
  list: Mirrored<Item>["list"],
  onRenewal: (renewal: Renewal<Item>) => Effect.Effect<void> = () => Effect.void,
) {
  const contracts = yield* Contracts
  yield* contracts.provide(Sources, { id: "acme", name: literal("Acme"), list })
  return yield* makeMirror({
    name: "read",
    contract: Sources,
    item: Item,
    every: "1 minute",
    onRenewal,
  })
})

describe("a mirror", () => {
  it.effect("keeps what a source gave once it fails, and says why", () =>
    Effect.gen(function* () {
      let answer: Effect.Effect<ReadonlyArray<Item>, Failure> = Effect.succeed([
        { id: "1", title: "One" },
      ])
      const mirror = yield* setup(Effect.suspend(() => answer))
      yield* mirror.refresh
      answer = Effect.fail(Failure.of("Down."))
      yield* mirror.refresh
      const [feed] = yield* mirror.feeds
      assert.deepStrictEqual(feed?.items, [{ id: "1", title: "One" }])
      assert.deepStrictEqual(feed?.problem, literal("Down."))
    }).pipe(Effect.scoped, Effect.provide(pluginServices("test"))),
  )

  it.effect("keeps what it had of the part of a source that does not answer", () =>
    Effect.gen(function* () {
      const held: Record<string, Effect.Effect<ReadonlyArray<Item>, Failure>> = {
        a: Effect.succeed([{ id: "a1", title: "One" }]),
        b: Effect.succeed([{ id: "b1", title: "Two" }]),
      }
      const mirror = yield* setup(
        listParts(["a", "b"], {
          nameOf: (part) => part,
          list: (part) => held[part] ?? Effect.succeed([]),
          isOf: ({ id }, part) => id.startsWith(part),
        }),
      )
      yield* mirror.refresh
      held.a = Effect.succeed([{ id: "a2", title: "Three" }])
      held.b = Effect.fail(Failure.of("Down."))
      yield* mirror.refresh
      const [feed] = yield* mirror.feeds
      assert.deepStrictEqual(
        feed?.items.map(({ id }) => id),
        ["a2", "b1"],
      )
      assert.deepStrictEqual(feed?.problem, literal("b: Down."))
    }).pipe(Effect.scoped, Effect.provide(pluginServices("test"))),
  )

  it.effect("says what each read after the first one renews", () =>
    Effect.gen(function* () {
      const [one, two] = [
        { id: "1", title: "One" },
        { id: "2", title: "Two" },
      ]
      let held: ReadonlyArray<Item> = [one]
      const renewals: Array<Renewal<Item>> = []
      const mirror = yield* setup(
        Effect.sync(() => held),
        (renewal) => Effect.sync(() => void renewals.push(renewal)),
      )
      yield* mirror.refresh
      assert.isEmpty(renewals.filter(({ before }) => before.length === 0))
      held = [one, two]
      yield* mirror.refresh
      const last = renewals.at(-1)
      assert.deepStrictEqual([last?.before, last?.after], [[one], [one, two]])
    }).pipe(Effect.scoped, Effect.provide(pluginServices("test"))),
  )

  it.effect("does not lose a change made while it reads", () =>
    Effect.gen(function* () {
      const asked = yield* Deferred.make<void>()
      const go = yield* Deferred.make<void>()
      let held: ReadonlyArray<Item> = [{ id: "1", title: "Before" }]
      let waits = false
      const mirror = yield* setup(
        Effect.gen(function* () {
          const seen = held
          if (!waits) return seen
          yield* Deferred.succeed(asked, undefined)
          yield* Deferred.await(go)
          return seen
        }),
      )
      yield* mirror.refresh
      waits = true
      const reading = yield* Effect.forkChild(mirror.refresh)
      yield* Deferred.await(asked)
      const after = { id: "1", title: "After" }
      held = [after]
      yield* mirror.change("1", () => Effect.succeed(after))
      yield* Deferred.succeed(go, undefined)
      yield* Fiber.join(reading)
      assert.deepStrictEqual((yield* mirror.find("1")).item, after)
    }).pipe(Effect.scoped, Effect.provide(pluginServices("test"))),
  )
})
