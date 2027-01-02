import { Failure } from "@daive/sdk/plugin"
import { type Contracts, openJsonFiles, storeContract } from "@daive/sdk/server"
import {
  type Condition,
  ITEM_ID,
  type ItemRef,
  matches,
  readSpaceView,
  View,
} from "@daive/sdk/work"
import { Clock, Effect, Schema } from "effect"

/** A view of mine, as its file says it: `daive/views/<id>.json`. */
const KeptView = Schema.Struct({
  store: Schema.String,
  name: Schema.NonEmptyString,
  conditions: View.fields.conditions,
})

/** The views of what the spaces hold: nothing keeps them. */
interface OfSpaces {
  readonly all: Effect.Effect<ReadonlyArray<View>>
  readonly find: (space: string, store: string) => Effect.Effect<View, Failure>
}

/** The stores of the plugins that run, and the views of each. */
export const makeStores = Effect.fn("makeStores")(function* (
  contracts: Contracts["Service"],
  ofSpaces: OfSpaces,
) {
  const files = yield* openJsonFiles("views", KeptView)
  const served = contracts.sources(storeContract)
  const store = Effect.fnUntraced(function* (id: string) {
    const found = (yield* served).find((one) => one.id === id)
    return found ?? (yield* Failure.of(`There is no store "${id}".`))
  })
  const builtIn = Effect.map(served, (all) => all.flatMap(({ views }) => views))

  const kept = Effect.gen(function* () {
    const { found } = yield* files.all
    const mine = found.map(
      ({ id, version, value: { name, ...view } }): View => ({
        ...{ id, ...view, name: { literal: name } },
        builtIn: false,
        version,
      }),
    )
    return [...(yield* builtIn), ...mine]
  })
  const view = Effect.fnUntraced(function* (of: string, id: string) {
    const inSpace = readSpaceView(id)
    // Asked alone: a space looks at the others to say what it holds.
    if (inSpace !== null && inSpace.store === of) return yield* ofSpaces.find(inSpace.space, of)
    const found = (yield* kept).find((one) => one.id === id && one.store === of)
    return found ?? (yield* Failure.of(`"${id}" is no view of ${of}.`))
  })

  return {
    all: Effect.flatMap(served, (all) => Effect.forEach(all, ({ info }) => info)),
    info: (id: string) => Effect.flatMap(store(id), ({ info }) => info),
    find: (ref: ItemRef) => Effect.flatMap(store(ref.store), ({ find }) => find(ref.id)),
    tell: (ref: ItemRef) => Effect.flatMap(store(ref.store), ({ tell }) => tell(ref.id)),
    items: Effect.fnUntraced(function* (
      id: string,
      conditions: ReadonlyArray<Condition>,
      most: number,
      of?: string,
    ) {
      const viewed = of === undefined ? [] : (yield* view(id, of)).conditions
      const { info, items } = yield* store(id)
      const { fields } = yield* info
      const now = yield* Clock.currentTimeMillis
      const found = (yield* items).filter(({ id, values }) =>
        matches(
          [...fields, ITEM_ID],
          [...viewed, ...conditions],
          { ...values, [ITEM_ID.name]: id },
          now,
        ),
      )
      return { items: found.slice(0, Math.max(0, most)), total: found.length }
    }),
    views: Effect.gen(function* () {
      return [...(yield* kept), ...(yield* ofSpaces.all)]
    }),
    view,
    saveView: Effect.fnUntraced(function* (
      id: string | null,
      was: string | null,
      view: typeof KeptView.Type,
    ) {
      yield* store(view.store)
      const taken = (yield* builtIn).map((one) => one.id)
      return yield* files.save(id, was, view.name, view, taken)
    }),
    removeView: files.remove,
  }
})
export type Stores = Effect.Success<ReturnType<typeof makeStores>>
