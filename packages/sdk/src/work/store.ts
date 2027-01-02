import { Schema } from "effect"
import { Text } from "../i18n/index.ts"
import {
  type Condition,
  Conditions,
  ME,
  matcherOf,
  StoreField,
  type StoreValue,
  StoreValues,
} from "./condition.ts"
import { RunPlace } from "./place.ts"

/** An item of any store, as what knows nothing of its plugin shows it. */
export const StoreItem = Schema.Struct({
  id: Schema.String,
  /** What people say it by, and cite it by when no other has it: `ENG-12`. */
  key: Schema.optionalKey(Schema.String),
  /** What people call it: `ENG-12 The cart loses its discount`. */
  title: Schema.String,
  href: Schema.String,
  /** Its address in the service it comes from: what is linked to it is found by it. */
  url: Schema.optionalKey(Schema.String),
  /** The addresses of what its service ties it to: the pull requests of an issue. */
  links: Schema.optionalKey(Schema.Array(Schema.String)),
  /** Nothing is left to do on it: done, merged. Left out by a store that does not know. */
  over: Schema.optionalKey(Schema.Boolean),
  values: StoreValues,
})
export type StoreItem = typeof StoreItem.Type

/** A store with a filter: "pull requests where I am a reviewer". */
export const View = Schema.Struct({
  id: Schema.String,
  store: Schema.String,
  name: Text,
  conditions: Conditions,
  /** It comes with its store: it can be copied, not changed. */
  builtIn: Schema.Boolean,
  /** To say which one a change is made on; `null` when it comes with its store. */
  version: Schema.NullOr(Schema.String),
})
export type View = typeof View.Type

/** The items of a store, on one of its views, or on it with other filters. */
export const viewHref = (
  { href }: Pick<StoreInfo, "href">,
  view: string,
  filters?: ReadonlyArray<Condition>,
) =>
  `${href}?view=${encodeURIComponent(view)}${
    filters === undefined ? "" : `&filters=${encodeURIComponent(JSON.stringify(filters))}`
  }`

/** A store, as it is shown to what does not know it. */
export const StoreInfo = Schema.Struct({
  /** `issues.issues`: its plugin first. */
  id: Schema.String,
  /** "Issues", then "Issue". */
  name: Text,
  one: Text,
  /** What one of its items is cited by: `issue`. `null` when its plugin says it otherwise. */
  prefix: Schema.NullOr(Schema.String),
  /** The name of a lucide icon. */
  icon: Schema.String,
  /** Where what starts on one of its items runs, unless someone says otherwise. */
  place: RunPlace,
  fields: Schema.Array(StoreField),
  belongs: Schema.Array(Schema.String),
  href: Schema.String,
})
export type StoreInfo = typeof StoreInfo.Type

export interface ReadField<Item> extends StoreField {
  readonly read: (item: Item) => StoreValue
}

/** Items of one kind and what they are filtered by, for the server side and the page alike. */
export interface Store<Item> extends Omit<StoreInfo, "fields" | "belongs"> {
  readonly fields: ReadonlyArray<ReadField<Item>>
  /** The fields that say where an item belongs, the best first: a rule is suggested from them. */
  readonly belongs?: ReadonlyArray<string>
  readonly item: (item: Item) => Omit<StoreItem, "values">
  /** The views it comes with, the first one shown first. */
  readonly views: ReadonlyArray<{
    readonly id: string
    readonly name: Text
    readonly conditions: ReadonlyArray<Condition>
  }>
}

export const defineStore = <Item>(store: Store<Item>): Store<Item> => store

export const valuesOf = <Item>({ fields }: Pick<Store<Item>, "fields">, item: Item): StoreValues =>
  Object.fromEntries(fields.map(({ name, read }) => [name, read(item)]))

/** The fields of a store as data. A choice without options offers what its items hold. */
export const fieldsOf = <Item>(
  { fields }: Pick<Store<Item>, "fields">,
  items: ReadonlyArray<Item>,
): ReadonlyArray<StoreField> =>
  fields.map(({ read, ...field }) => {
    if (field.type !== "choice" || field.options !== undefined) return field
    const held = new Set(
      items.flatMap((item) => {
        const value = read(item)
        return Array.isArray(value) ? value : value === null ? [] : [String(value)]
      }),
    )
    held.delete("")
    if (field.people === true) held.add(ME)
    return {
      ...field,
      options: [...held]
        .toSorted((a, b) => a.localeCompare(b))
        .map((value) => ({ value, label: { literal: value } })),
    }
  })

/** The field of no store that every item has: what it is known by. What a space holds is told so. */
export const ITEM_ID: StoreField = { name: "@id", label: { literal: "" }, type: "choice" }

/** What an item holds in a choice, as people say it. One that is me is there by their name already. */
export const textsOf = (
  { options }: Pick<StoreField, "options">,
  value: string | ReadonlyArray<string>,
): ReadonlyArray<Text> =>
  [value]
    .flat()
    .filter((one) => one !== "" && one !== ME)
    .map((one) => options?.find((option) => option.value === one)?.label ?? { literal: one })

/** The items of which every condition is true. */
export const itemsIn = <Item>(
  store: Pick<Store<Item>, "fields"> & Partial<Pick<Store<Item>, "item">>,
  items: ReadonlyArray<Item>,
  conditions: ReadonlyArray<Condition>,
  now: number,
): ReadonlyArray<Item> => {
  const fields = [
    ...store.fields,
    { ...ITEM_ID, read: (item: Item) => store.item?.(item).id ?? null },
  ]
  const isOne = matcherOf(fields, conditions, now)
  return items.filter((item) => isOne((field) => field.read(item)))
}

/** The store as data, for what does not know it. */
export const infoOf = <Item>(store: Store<Item>, items: ReadonlyArray<Item>): StoreInfo => {
  const { id, name, one, prefix, icon, place, href, belongs = [] } = store
  return { id, name, one, prefix, icon, place, href, belongs, fields: fieldsOf(store, items) }
}

export const viewsOf = <Item>({ id: store, views }: Store<Item>): ReadonlyArray<View> =>
  views.map((view) => ({ ...view, store, builtIn: true, version: null }))

export const itemOf = <Item>(store: Store<Item>, item: Item): StoreItem => ({
  ...store.item(item),
  values: valuesOf(store, item),
})
