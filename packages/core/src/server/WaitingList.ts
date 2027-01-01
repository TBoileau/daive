import type { WaitingItem } from "@daive/sdk/plugin"
import type { Waiting } from "@daive/sdk/server"
import { Context, Effect, Layer, Ref } from "effect"
import { ChangeHub } from "./ChangeHub.ts"

type Items = ReadonlyArray<WaitingItem>

/** What waits for me, as each plugin last said. */
export class WaitingList extends Context.Service<
  WaitingList,
  {
    readonly of: (plugin: string) => Waiting["Service"]
    readonly all: Effect.Effect<ReadonlyArray<{ readonly plugin: string; readonly items: Items }>>
  }
>()("@daive/core/WaitingList") {
  static readonly layer = Layer.effect(
    WaitingList,
    Effect.gen(function* () {
      const hub = yield* ChangeHub
      const shown = yield* Ref.make<ReadonlyMap<string, Items>>(new Map())
      return WaitingList.of({
        of: (plugin) => ({
          show: (items) =>
            Ref.update(shown, (all) => new Map(all).set(plugin, items)).pipe(
              Effect.andThen(hub.publish("core")),
            ),
        }),
        all: Effect.map(Ref.get(shown), (all) =>
          [...all].flatMap(([plugin, items]) => (items.length === 0 ? [] : [{ plugin, items }])),
        ),
      })
    }),
  )
}
