import { Failure } from "@daive/sdk/plugin"
import { fieldsOfJsonSchema, type NamedSchemas, refsOf } from "@daive/sdk/schema"
import { Changes, type Document, Documents, Events, openJsonFiles, slugOf } from "@daive/sdk/server"
import { Clock, Effect, Result, Schema, Semaphore } from "effect"
import {
  checkerOf,
  type Item,
  isToRepair,
  itemHref,
  KeptItem,
  OwnStore,
  patched,
  titleFieldOf,
  titleOf,
  type Values,
} from "../shared/item.ts"
import { type ListedStore, stores } from "../shared/plugin.ts"
import { storeIdOf } from "../shared/store.ts"

const Kept = Schema.Struct({
  /** The number of the next one: what ran on an item is never that of another. */
  next: Schema.Number,
  items: Schema.Array(KeptItem),
})
type Kept = typeof Kept.Type

/** The stores a person makes, and the items of each. */
export const makeOwnStores = Effect.fn("makeOwnStores")(function* () {
  const changes = yield* Changes
  const documents = yield* Documents
  const { emit } = (yield* Events).of(stores)
  const files = yield* openJsonFiles("stores", OwnStore)
  const schemaFiles = yield* openJsonFiles("schemas", Schema.Json)

  /** The schemas of the project; one that is wrong is said on their page. */
  const named = Effect.map(
    schemaFiles.all,
    ({ found }): NamedSchemas =>
      Object.fromEntries(
        found.flatMap(({ id, value }) => {
          const read = Result.try(() => fieldsOfJsonSchema(value))
          return Result.isSuccess(read) ? [[id, read.success]] : []
        }),
      ),
  )

  const opening = yield* Semaphore.make(1)
  const opened = new Map<string, Document<Kept>>()
  /** Opened once: two documents on one file would each write over the other. */
  const itemsOf = (store: string) =>
    Effect.gen(function* () {
      const before = opened.get(store)
      if (before !== undefined) return before
      const document = yield* documents.open(`items-${store}`, Kept, { next: 1, items: [] })
      opened.set(store, document)
      return document
    }).pipe(opening.withPermit)

  const find = Effect.fnUntraced(function* (id: string) {
    const { found, problems } = yield* files.all
    const store = found.find((one) => one.id === id)
    if (store !== undefined) return store
    const wrong = problems.find(({ file }) => file.endsWith(`/${id}.json`))
    return yield* wrong === undefined
      ? Failure.of(`There is no store "${id}".`)
      : new Failure({ reason: wrong.problem })
  })

  /** A store with what reads its items. `id` is that of a file: it is part of a path. */
  const openWith = Effect.fnUntraced(function* (id: string, own: OwnStore, schemas: NamedSchemas) {
    const document = yield* itemsOf(id)
    const check = checkerOf(own.fields, schemas)
    const shown = (item: KeptItem): Item => ({
      ...item,
      ...check(item.values),
      title: titleOf(own, item.values, `#${item.id}`),
    })
    const one = Effect.fnUntraced(function* (item: string) {
      const found = (yield* document.get).items.find(({ id }) => id === item)
      return found ?? (yield* Failure.of(`${own.name} has no item "${item}".`))
    })
    /** Gives the items of `next` their new values, and what each was and is. */
    const write = Effect.fnUntraced(function* (next: ReadonlyMap<string, Values>) {
      const updatedAt = yield* Clock.currentTimeMillis
      const before = (yield* document.get).items.filter(({ id }) => next.has(id))
      const done = before.map((item) => ({
        before: shown(item),
        after: shown({
          ...{ ...item, updatedAt, version: item.version + 1 },
          values: next.get(item.id) ?? item.values,
        }),
      }))
      const after = new Map(done.map((each) => [each.after.id, each.after]))
      yield* document.update((kept) => ({
        ...kept,
        items: kept.items.map((item) => after.get(item.id) ?? item),
      }))
      return done
    })
    /** Refuses values the fields do not describe; what was there before them stays. */
    const checked = Effect.fnUntraced(function* (before: Values, patch: Values) {
      const unknown = Object.keys(patch).find(
        (name) => patch[name] !== null && !own.fields.some((field) => field.name === name),
      )
      if (unknown !== undefined) return yield* Failure.of(`${own.name} has no field "${unknown}".`)
      const values = patched(before, patch)
      const [problem] = check(values).problems
      if (problem === undefined) return values
      const { field, expected, held } = problem
      return yield* Failure.of(
        expected === null
          ? `"${field}" is required, and empty.`
          : `"${field}": ${expected}. It holds: ${held}`,
      )
    })
    return {
      ...{ own, schemas, document, shown, one, write, checked },
      all: Effect.map(document.get, ({ items }) => items.map(shown)),
    }
  })

  const open = Effect.fnUntraced(function* (id: string) {
    const { value } = yield* find(id)
    return yield* openWith(id, value, yield* named)
  })

  /** The ids `name` would give and that still have the items of a store whose file is gone. */
  const leftBy = Effect.fnUntraced(function* (name: string) {
    const base = slugOf(name)
    const left: Array<string> = []
    if (base === "") return left
    const { found, problems } = yield* files.all
    for (let n = 1; ; n += 1) {
      const id = n === 1 ? base : `${base}-${n}`
      if (found.some((one) => one.id === id)) continue
      if (problems.some(({ file }) => file.endsWith(`/${id}.json`))) continue
      const { items } = yield* (yield* itemsOf(id)).get
      if (items.length === 0) return left
      left.push(id)
    }
  })

  const say = (
    event: keyof typeof stores.events,
    store: string,
    { id, title, values }: Item,
    more: Readonly<Record<string, Schema.Json>> = {},
  ) =>
    Effect.andThen(
      emit(event, {
        title,
        href: itemHref(store, id),
        data: { store, id, title, values, ...more },
        // One that is gone would be looked for, and what starts on it refused.
        ...(event === "removed" ? {} : { item: { store: storeIdOf(store), id } }),
      }),
      changes.publish,
    )
  const sayChanged = (
    store: string,
    { before, after }: { readonly before: Item; readonly after: Item },
  ) => {
    const names = new Set([...Object.keys(before.values), ...Object.keys(after.values)])
    const fields = [...names].filter(
      (name) => JSON.stringify(before.values[name]) !== JSON.stringify(after.values[name]),
    )
    return fields.length === 0
      ? Effect.void
      : say("changed", store, after, { fields: fields.join(", ") })
  }

  /** One change at a time: each is checked against what it changes. */
  const writing = yield* Semaphore.make(1)

  return {
    files: files.all,
    find,
    named,
    list: Effect.gen(function* () {
      const { found, problems } = yield* files.all
      const schemas = yield* named
      const [wrong, listed] = yield* Effect.partition(found, ({ id, file, version, value }) =>
        Effect.flatMap(openWith(id, value, schemas), ({ all }) => all).pipe(
          Effect.map(
            (items): ListedStore => ({
              ...{ ...value, id, file, version, count: items.length },
              toRepair: items.filter(isToRepair).length,
            }),
          ),
          Effect.mapError(({ reason }) => ({ file, problem: reason })),
        ),
      ).pipe(Effect.map(([read, failed]) => [failed, read] as const))
      return { stores: listed, problems: [...problems, ...wrong] }
    }),
    items: (store: string) => Effect.flatMap(open(store), ({ all }) => all),
    item: Effect.fnUntraced(function* (store: string, id: string) {
      const { own, shown, one } = yield* open(store)
      return { own, item: shown(yield* one(id)) }
    }),
    save: Effect.fnUntraced(function* (id: string | null, was: string | null, store: OwnStore) {
      if (titleFieldOf(store)?.name !== store.title) {
        return yield* Failure.of(
          `"${store.title}" cannot be the title: it is a field that is a text, a link, a choice, a number or a date.`,
        )
      }
      const schemas = yield* named
      const missing = refsOf(store.fields).find((ref) => !Object.hasOwn(schemas, ref))
      if (missing !== undefined) return yield* Failure.of(`There is no schema "${missing}".`)
      const left = id === null ? yield* leftBy(store.name) : []
      return yield* files.save(id, was, store.name, store, left)
    }),
    remove: Effect.fnUntraced(function* (id: string, count: number) {
      const { found, problems } = yield* files.all
      // One that cannot be read may go too, but what is no file is no path.
      const isThere =
        found.some((one) => one.id === id) ||
        problems.some(({ file }) => file.endsWith(`/${id}.json`))
      if (!isThere) return yield* Failure.of(`There is no store "${id}".`)
      const document = yield* itemsOf(id)
      const { items } = yield* document.get
      if (items.length !== count) {
        return yield* Failure.of(`It now holds ${items.length} items: look at it again first.`)
      }
      yield* files.remove(id)
      yield* document.update(({ next }) => ({ next, items: [] }))
      yield* changes.publish
    }, writing.withPermit),
    add: Effect.fnUntraced(function* (store: string, given: Values) {
      const { document, shown, checked } = yield* open(store)
      const values = yield* checked({}, given)
      const now = yield* Clock.currentTimeMillis
      const { items } = yield* document.update(({ next, items: before }) => ({
        next: next + 1,
        items: [{ id: `${next}`, version: 1, values, createdAt: now, updatedAt: now }, ...before],
      }))
      const [added] = items
      if (added === undefined) return yield* Failure.of("The item was not kept.")
      const item = shown(added)
      yield* say("added", store, item)
      return item
    }, writing.withPermit),
    /** `was`: the version that was read, `null` for who did not read it. */
    change: Effect.fnUntraced(function* (
      store: string,
      id: string,
      was: number | null,
      patch: Values,
    ) {
      const { one, shown, write, checked } = yield* open(store)
      const before = yield* one(id)
      const { version, values } = before
      if (was !== null && was !== version) {
        return yield* Failure.of("It changed since it was read: look at it again first.")
      }
      const next = yield* checked(values, patch)
      if (JSON.stringify(next) === JSON.stringify(values)) return shown(before)
      const [done] = yield* write(new Map([[id, next]]))
      if (done === undefined) return yield* Failure.of("The item was not kept.")
      yield* sayChanged(store, done)
      return done.after
    }, writing.withPermit),
    removeItem: Effect.fnUntraced(function* (store: string, id: string) {
      const { document, shown, one } = yield* open(store)
      const item = yield* one(id)
      yield* document.update((kept) => ({
        ...kept,
        items: kept.items.filter((each) => each.id !== id),
      }))
      yield* say("removed", store, shown(item))
    }, writing.withPermit),
    repair: Effect.fnUntraced(function* (
      store: string,
      only: string | null,
      from: string,
      to: string | null,
    ) {
      const { own, schemas, all, write } = yield* open(store)
      if (own.fields.some(({ name }) => name === from)) {
        return yield* Failure.of(`"${from}" is a field of ${own.name}: change it in the item.`)
      }
      const target = own.fields.find(({ name }) => name === to)
      if (to !== null && target === undefined) {
        return yield* Failure.of(`${own.name} has no field "${to}".`)
      }
      const fits = checkerOf(target === undefined ? [] : [target], schemas)
      const taken = (yield* all).filter(({ id, values }) => {
        const value = values[from]
        if ((only !== null && id !== only) || !Object.hasOwn(values, from)) return false
        if (to === null || value === undefined) return true
        return !Object.hasOwn(values, to) && fits({ [to]: value }).problems.length === 0
      })
      if (taken.length === 0) {
        return yield* Failure.of(
          to === null
            ? `Nothing holds "${from}" any more.`
            : `Nothing of "${from}" can go in "${to}": it is filled already, or the value does not fit.`,
        )
      }
      const done = yield* write(
        new Map(
          taken.map(({ id, values }) => [
            id,
            patched(values, {
              ...(to === null ? {} : { [to]: values[from] ?? null }),
              [from]: null,
            }),
          ]),
        ),
      )
      yield* Effect.forEach(done, (each) => sayChanged(store, each), { discard: true })
      return taken.length
    }, writing.withPermit),
  }
})
export type OwnStores = Effect.Success<ReturnType<typeof makeOwnStores>>
