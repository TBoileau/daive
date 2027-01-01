import { defineServerPlugin, serveReferences } from "@daive/sdk/server"
import { Effect } from "effect"
import { stores } from "../shared/plugin.ts"
import { offerActions } from "./actions.ts"
import { itemReferences } from "./itemReferences.ts"
import { makeOwnStores } from "./makeOwnStores.ts"
import { serveOwnStores } from "./serveOwnStores.ts"

/** What answers the pages of the stores, and opens each of them to the rest of Daive. */
export const answers = () =>
  stores.rpcs.toLayer(
    Effect.gen(function* () {
      const own = yield* makeOwnStores()
      const follow = yield* serveOwnStores(own)
      yield* offerActions(own)
      yield* serveReferences(itemReferences(own))
      return {
        ListStores: () => own.list,
        SaveStore: ({ id, was, store }) => Effect.tap(own.save(id, was, store), () => follow),
        RemoveStore: ({ id, items }) => Effect.andThen(own.remove(id, items), follow),
        ListItems: ({ store }) => own.items(store),
        AddItem: ({ store, values }) => Effect.map(own.add(store, values), ({ id }) => id),
        ChangeItem: ({ store, id, was, values }) =>
          Effect.asVoid(own.change(store, id, was, values)),
        RemoveItem: ({ store, id }) => own.removeItem(store, id),
        RepairField: ({ store, item, from, to }) => own.repair(store, item, from, to),
      }
    }),
  )

export default defineServerPlugin(stores, answers)
