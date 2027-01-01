import { assert, it } from "@effect/vitest"
import { Deferred, Effect, Fiber, Layer } from "effect"
import { ChangeHub } from "./ChangeHub.ts"
import { WaitingList } from "./WaitingList.ts"

it.effect("says to what asks what was answered, and by whom, once it is whole", () =>
  Effect.gen(function* () {
    const list = yield* WaitingList
    const heard: Array<unknown> = []
    const { show } = yield* list.of("notes")
    const item = {
      ...{ id: "a", title: "Publish it", reason: { literal: "It goes out" }, href: "/", at: 0 },
    }
    const ask = {
      ...{ id: "go", text: { literal: "" }, many: false, words: false },
      options: [{ id: "yes", label: { literal: "Yes" } }],
    }
    yield* show(
      [
        { ...item, asks: [ask] },
        { ...item, id: "b" },
      ],
      (...said) => Effect.sync(() => void heard.push(said)),
    )
    const yes = { go: { options: ["yes"], words: "" } }
    const by = { type: "space", id: "beta", name: "Beta" } as const
    yield* Effect.flip(list.answer("notes", "a", {}, by))
    yield* Effect.flip(list.answer("notes", "b", yes, by))
    yield* list.answer("notes", "a", yes, by)
    assert.deepStrictEqual(heard, [["a", yes, by]])

    const done = yield* Deferred.make<void>()
    yield* show([{ ...item, asks: [ask] }], () => Deferred.await(done))
    const first = yield* Effect.forkChild(list.answer("notes", "a", yes, by), {
      startImmediately: true,
    })
    yield* Effect.flip(list.answer("notes", "a", yes, by))
    yield* Deferred.succeed(done, undefined)
    yield* Fiber.join(first)
  }).pipe(Effect.scoped, Effect.provide(WaitingList.layer.pipe(Layer.provide(ChangeHub.layer)))),
)
