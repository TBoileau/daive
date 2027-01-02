import { Failure } from "@daive/sdk/plugin"
import { type Contracts, openJsonFiles, storeContract } from "@daive/sdk/server"
import {
  type Condition,
  type Gathered,
  ITEM_ID,
  type ItemRead,
  type ItemRef,
  matches,
  readSpaceView,
  type StoreItem,
  tiedTo,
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

  /** What a store holds and how it is read, once for all that is asked of it at once. */
  const load = Effect.fnUntraced(function* (id: string) {
    const { info, items } = yield* store(id)
    return { fields: [...(yield* info).fields, ITEM_ID], all: yield* items }
  })
  const select = (
    { fields, all }: Effect.Success<ReturnType<typeof load>>,
    conditions: ReadonlyArray<Condition>,
    now: number,
  ) =>
    all.filter(({ id, values }) =>
      matches(fields, conditions, { ...values, [ITEM_ID.name]: id }, now),
    )
  const conditionsOf = (id: string, of: string | undefined) =>
    of === undefined ? Effect.succeed([]) : Effect.map(view(id, of), ({ conditions }) => conditions)
  const upTo = (found: ReadonlyArray<StoreItem>, most: number) => ({
    items: found.slice(0, Math.max(0, most)),
    total: found.length,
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
      const viewed = yield* conditionsOf(id, of)
      const now = yield* Clock.currentTimeMillis
      return upTo(select(yield* load(id), [...viewed, ...conditions], now), most)
    }),
    /** Several reads, where one may look at what those before it found. */
    gather: Effect.fn("stores.gather")(function* (reads: ReadonlyArray<ItemRead>) {
      const now = yield* Clock.currentTimeMillis
      const whole = new Map<string, ReadonlyArray<StoreItem>>()
      const loaded = new Map<string, Effect.Success<ReturnType<typeof load>>>()
      const viewed = new Map<string, ReadonlyArray<Condition>>()
      const given: Record<string, Gathered[string]> = {}
      for (const { name, store, view, conditions = [], id, tiedTo: to, most } of reads) {
        const others = to === undefined ? undefined : whole.get(to)
        if (to !== undefined && others === undefined) {
          return yield* Failure.of(`"${name}" is tied to "${to}", which is not read before it.`)
        }
        const isTied = others === undefined ? () => true : tiedTo(others)
        const held = loaded.get(store) ?? (yield* load(store))
        loaded.set(store, held)
        const key = `${store} ${view ?? ""}`
        const ofView = viewed.get(key) ?? (yield* conditionsOf(store, view))
        viewed.set(key, ofView)
        const found = select(held, [...ofView, ...conditions], now).filter(
          (one) => (id === undefined || one.id === id) && isTied(one),
        )
        whole.set(name, found)
        given[name] = upTo(found, most)
      }
      return given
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
