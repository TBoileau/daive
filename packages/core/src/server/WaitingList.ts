import {
  type AnsweredBy,
  Failure,
  missingIn,
  type WaitingAnswer,
  type WaitingItem,
} from "@daive/sdk/plugin"
import type { HearAnswer, Waiting } from "@daive/sdk/server"
import { Context, Effect, Layer, Ref, type Scope } from "effect"
import { ChangeHub } from "./ChangeHub.ts"

interface Said {
  readonly items: ReadonlyArray<WaitingItem>
  readonly hear?: HearAnswer | undefined
}

/** What waits for me, as each plugin last said. */
export class WaitingList extends Context.Service<
  WaitingList,
  {
    /** What `plugin` shows goes with the scope: one that is off waits for nothing. */
    readonly of: (plugin: string) => Effect.Effect<Waiting["Service"], never, Scope.Scope>
    readonly all: Effect.Effect<
      ReadonlyArray<{ readonly plugin: string; readonly items: ReadonlyArray<WaitingItem> }>
    >
    /** Says to what asks what was answered, once the answer is whole. */
    readonly answer: (
      plugin: string,
      id: string,
      answer: WaitingAnswer,
      by: AnsweredBy,
    ) => Effect.Effect<void, Failure>
  }
>()("@daive/core/WaitingList") {
  static readonly layer = Layer.effect(
    WaitingList,
    Effect.gen(function* () {
      const hub = yield* ChangeHub
      const shown = yield* Ref.make<ReadonlyMap<string, Said>>(new Map())
      const answering = new Set<string>()
      return WaitingList.of({
        of: (plugin) => {
          const show: Waiting["Service"]["show"] = (items, hear) =>
            Ref.update(shown, (all) => new Map(all).set(plugin, { items, hear })).pipe(
              Effect.andThen(hub.publish("core")),
            )
          return Effect.acquireRelease(Effect.succeed({ show }), () => show([]))
        },
        all: Effect.map(Ref.get(shown), (all) =>
          [...all].flatMap(([plugin, { items }]) =>
            items.length === 0 ? [] : [{ plugin, items }],
          ),
        ),
        answer: Effect.fnUntraced(function* (plugin, id, answer, by) {
          const said = (yield* Ref.get(shown)).get(plugin)
          const asks = said?.items.find((one) => one.id === id)?.asks
          if (asks === undefined || said?.hear === undefined) {
            return yield* Failure.of("It does not wait for an answer.")
          }
          const missing = missingIn(asks, answer)
          if (missing !== null) {
            return yield* Failure.of(`"${missing}" is not answered with what it offers.`)
          }
          const key = `${plugin} ${id}`
          // It stays shown until what asks says otherwise: two clicks would be two comments.
          yield* Effect.acquireUseRelease(
            Effect.suspend(() => {
              if (answering.has(key)) return Effect.fail(Failure.of("It is being answered."))
              return Effect.sync(() => void answering.add(key))
            }),
            () => said.hear?.(id, answer, by) ?? Effect.void,
            () => Effect.sync(() => void answering.delete(key)),
          )
        }),
      })
    }),
  )
}
