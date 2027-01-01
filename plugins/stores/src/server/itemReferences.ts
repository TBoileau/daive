import { literal } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import type { ReferenceKind } from "@daive/sdk/server"
import { Effect } from "effect"
import { itemHref, storeHref } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import { stores } from "../shared/plugin.ts"
import { storeIdOf } from "../shared/store.ts"
import type { OwnStores } from "./makeOwnStores.ts"
import { whole } from "./serveOwnStores.ts"

const PLAIN = { state: null, tint: null } as const

/** `@store/contacts` and `@store/contacts/12`: one prefix for the stores I make, and their items. */
export const itemReferences = (own: OwnStores): ReferenceKind => {
  const items = (store: string) => Effect.orElseSucceed(own.items(store), () => [])
  return {
    ...{ prefix: "store", name: StoresMessages.text("store"), icon: "database" },
    plugin: stores.id,
    all: Effect.gen(function* () {
      const { found } = yield* own.files
      const all = yield* Effect.forEach(found, ({ id, value: { name, icon } }) =>
        Effect.map(items(id), (held) => [
          { ...PLAIN, id, title: name, detail: null, icon, href: storeHref(id) },
          ...held.map((item) => ({
            ...{ ...PLAIN, id: `${id}/${item.id}`, title: item.title, detail: literal(name) },
            ...{ icon, href: itemHref(id, item.id) },
          })),
        ]),
      )
      // The stores first: what is typed after one of them finds its items.
      return [
        ...all.flatMap(([store]) => (store ? [store] : [])),
        ...all.flatMap(([, ...of]) => of),
      ]
    }),
    item: (asked) => {
      const [id = "", item] = asked.split("/")
      return item === undefined
        ? Effect.fail(Failure.of("It is a store, not one of its items."))
        : Effect.succeed({ store: storeIdOf(id), id: item })
    },
    read: Effect.fnUntraced(function* (asked) {
      const [id = "", item] = asked.split("/")
      const store = (yield* own.files).found.find((one) => one.id === id)
      if (store === undefined) return yield* Failure.of(`There is no store "${id}".`)
      const held = yield* own.items(id)
      if (item === undefined) {
        const { name, fields } = store.value
        return JSON.stringify({ store: id, name, fields, items: held.length }, null, 2)
      }
      const found = held.find((one) => one.id === item)
      return found === undefined
        ? yield* Failure.of(`${store.value.name} has no item "${item}".`)
        : whole(id, store.value.name, found)
    }),
  }
}
