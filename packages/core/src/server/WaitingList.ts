import type { WaitingItem } from "@daive/sdk/plugin"
import type { Waiting } from "@daive/sdk/server"
import { Context, Effect, Layer, Ref, type Scope } from "effect"
import { ChangeHub } from "./ChangeHub.ts"

type Items = ReadonlyArray<WaitingItem>

/** What waits for me, as each plugin last said. */
export class WaitingList extends Context.Service<
  WaitingList,
  {
    /** What `plugin` shows goes with the scope: one that is off waits for nothing. */
    readonly of: (plugin: string) => Effect.Effect<Waiting["Service"], never, Scope.Scope>
    readonly all: Effect.Effect<ReadonlyArray<{ readonly plugin: string; readonly items: Items }>>
  }
>()("@daive/core/WaitingList") {
  static readonly layer = Layer.effect(
    WaitingList,
    Effect.gen(function* () {
      const hub = yield* ChangeHub
      const shown = yield* Ref.make<ReadonlyMap<string, Items>>(new Map())
      return WaitingList.of({
        of: (plugin) => {
          const show = (items: Items) =>
            Ref.update(shown, (all) => new Map(all).set(plugin, items)).pipe(
              Effect.andThen(hub.publish("core")),
            )
          return Effect.acquireRelease(Effect.succeed({ show }), () => show([]))
        },
        all: Effect.map(Ref.get(shown), (all) =>
          [...all].flatMap(([plugin, items]) => (items.length === 0 ? [] : [{ plugin, items }])),
        ),
      })
    }),
  )
}
