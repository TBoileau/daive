import { Failure } from "@daive/sdk/plugin"
import { jsonSchemaOf } from "@daive/sdk/schema"
import { Actions } from "@daive/sdk/server"
import { Conditions, itemsIn, saidOf } from "@daive/sdk/work"
import { Clock, Effect, Schema } from "effect"
import { type Item, isFound, titleOf, Values } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import { storeOf } from "../shared/store.ts"
import type { OwnStores } from "./makeOwnStores.ts"

const words = StoresMessages.text
const inStore = { store: Schema.String }
const byId = { ...inStore, id: Schema.String }
const MOST = 100

/** An item as scripts and agents get it. */
const told = ({ id, title, values, problems, leftovers }: Item) => ({
  ...{ id, title, values },
  ...(problems.length === 0 ? {} : { doesNotFit: problems.map(({ field }) => field) }),
  ...(leftovers.length === 0 ? {} : { withoutField: leftovers }),
})

/** What scripts and agents may do with the stores. */
export const offerActions = Effect.fnUntraced(function* (own: OwnStores) {
  const { provide } = yield* Actions
  yield* provide({
    name: "describe",
    title: words("actionDescribe"),
    help: "Gives each store: its `id`, its name, how many items it has, the JSON Schema of their values, and the fields `where` of stores.list may name.",
    effect: "read",
    input: Schema.Struct({}),
    run: () =>
      Effect.map(Effect.all([own.list, own.named]), ([{ stores }, named]) =>
        stores.map((store) => ({
          ...{ id: store.id, name: store.name, count: store.count },
          schema: jsonSchemaOf(store.fields, named),
          where: storeOf(store.id, store).fields.map(({ name, type }) => ({ name, type })),
        })),
      ),
  })
  yield* provide({
    name: "list",
    title: words("actionList"),
    help: 'Gives the items of `store`, the last added first, and how many there are in all: those that hold `search`, and of which every condition of `where` is true, such as {"field":"status","operator":"is","values":["lead"]}. At most 100, from `skip` on.',
    effect: "read",
    input: Schema.Struct({
      ...inStore,
      search: Schema.optionalKey(Schema.String),
      where: Schema.optionalKey(Conditions),
      skip: Schema.optionalKey(
        Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
      ),
    }),
    run: Effect.fnUntraced(function* ({ store, search = "", where = [], skip = 0 }) {
      const { value } = yield* own.find(store)
      const now = yield* Clock.currentTimeMillis
      const known = storeOf(store, value)
      // Left out, it would give what was to be kept from it.
      const wrong = where.find(
        (one) => saidOf([one]).length === 0 || !known.fields.some(({ name }) => name === one.field),
      )
      if (wrong !== undefined) {
        return yield* Failure.of(
          `This condition has no value, or "${wrong.field}" is not a field stores.describe gives: ${JSON.stringify(wrong)}`,
        )
      }
      const found = itemsIn(known, yield* own.items(store), where, now).filter((item) =>
        isFound(item, search),
      )
      return { items: found.slice(skip, skip + MOST).map(told), total: found.length }
    }),
  })
  yield* provide({
    name: "read",
    title: words("actionRead"),
    help: "Gives the item `id` of `store`.",
    effect: "read",
    input: Schema.Struct(byId),
    run: ({ store, id }) => Effect.map(own.item(store, id), ({ item }) => told(item)),
  })
  yield* provide({
    name: "add",
    title: words("actionAdd"),
    help: "Adds an item to `store`, with a value for each field by its name, as stores.describe says them. Gives the item.",
    effect: "write",
    input: Schema.Struct({ ...inStore, values: Values }),
    about: ({ store, values }) =>
      Effect.map(own.find(store), ({ value }) =>
        words("aboutAdd", { title: titleOf(value, values, value.one), store: value.name }),
      ),
    run: ({ store, values }) => Effect.map(own.add(store, values), told),
  })
  yield* provide({
    name: "change",
    title: words("actionChange"),
    help: "Changes the fields `values` names in the item `id` of `store`: null empties one, the others stay as they are. Gives the item.",
    effect: "write",
    input: Schema.Struct({ ...byId, values: Values }),
    about: ({ store, id, values }) =>
      Effect.map(own.item(store, id), ({ own: { name }, item }) =>
        words("aboutChange", {
          ...{ title: item.title, store: name },
          fields: Object.keys(values).join(", "),
        }),
      ),
    run: ({ store, id, values }) => Effect.map(own.change(store, id, null, values), told),
  })
  yield* provide({
    name: "remove",
    title: words("actionRemove"),
    help: "Removes the item `id` of `store`, for good.",
    effect: "write",
    input: Schema.Struct(byId),
    about: ({ store, id }) =>
      Effect.map(own.item(store, id), ({ own: { name }, item }) =>
        words("aboutRemove", { title: item.title, store: name }),
      ),
    run: ({ store, id }) => own.removeItem(store, id),
  })
})
