import { Schema } from "effect"
import { Text } from "../i18n/index.ts"
import { Conditions } from "./condition.ts"
import { StoreItem } from "./store.ts"
import { StoreFilter } from "./subject.ts"

/** Items to read of a store, among others read with them. */
export const ItemRead = Schema.Struct({
  /** What it is asked as: what is found is given under it. */
  name: Schema.String,
  store: Schema.String,
  /** Those of this view only. */
  view: Schema.optionalKey(Schema.String),
  conditions: Schema.optionalKey(Conditions),
  /** This one alone. */
  id: Schema.optionalKey(Schema.String),
  /** A read before this one: only what is tied to something found there, as a pull request is. */
  tiedTo: Schema.optionalKey(Schema.String),
  most: Schema.Number,
})
export type ItemRead = typeof ItemRead.Type

/** What was found, by the name of each read. */
export const Gathered = Schema.Record(
  Schema.String,
  Schema.Struct({ items: Schema.Array(StoreItem), total: Schema.Number }),
)
export type Gathered = typeof Gathered.Type

type Addressed = Pick<StoreItem, "url" | "links">

/** Says of an item whether its service ties it to one of `items`. */
export const tiedTo = (items: ReadonlyArray<Addressed>) => {
  const urls = new Set(items.flatMap(({ url }) => url ?? []))
  const all = new Set(items.flatMap(({ links }) => links ?? []))
  return ({ url, links }: Addressed): boolean =>
    (url !== undefined && all.has(url)) || links?.some((link) => urls.has(link)) === true
}

/** A space, and what it gives to the templates it shows: see `filledBy`. */
export const GivenBySpace = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** The name of a lucide icon. */
  icon: Schema.String,
  about: Schema.Array(StoreFilter),
  answers: Schema.Record(Schema.String, Schema.Json),
})
export type GivenBySpace = typeof GivenBySpace.Type

/** What an action would do, as the person who is asked reads it. */
export const ActionSaid = Schema.Struct({
  /** "Comment on an issue" */
  title: Text,
  /** What it would change, and where. */
  about: Text,
})
export type ActionSaid = typeof ActionSaid.Type
