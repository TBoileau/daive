import { type NamedSchemas, readerOf, SchemaFields } from "@daive/sdk/schema"
import { hasWords } from "@daive/sdk/work"
import { Result, Schema } from "effect"

/** A store I made, as its file says it: `daive/stores/<id>.json`. */
export const OwnStore = Schema.Struct({
  name: Schema.NonEmptyString,
  /** What one of its items is called; "" when nobody said it. */
  one: Schema.String,
  /** The name of a lucide icon. */
  icon: Schema.String,
  /** The field an item is called by. */
  title: Schema.String,
  fields: SchemaFields,
})
export type OwnStore = typeof OwnStore.Type

export const Values = Schema.Record(Schema.String, Schema.Json)
export type Values = typeof Values.Type

/** An item as it is kept. Its values are never read with the fields: these may change after them. */
export const KeptItem = Schema.Struct({
  /** A number in its store, never given twice. */
  id: Schema.String,
  /** Another one at each change. */
  version: Schema.Number,
  values: Values,
  createdAt: Schema.Number,
  updatedAt: Schema.Number,
})
export type KeptItem = typeof KeptItem.Type

/** An item, and how it stands with the fields its store has now. */
export const Item = Schema.Struct({
  ...KeptItem.fields,
  title: Schema.String,
  /** What does not fit; `expected` is `null` for a field that is required and empty. */
  problems: Schema.Array(
    Schema.Struct({
      field: Schema.String,
      expected: Schema.NullOr(Schema.String),
      held: Schema.String,
    }),
  ),
  /** What it holds that no field describes any more. */
  leftovers: Schema.Array(Schema.String),
})
export type Item = typeof Item.Type

export const isToRepair = ({ problems, leftovers }: Pick<Item, "problems" | "leftovers">) =>
  problems.length + leftovers.length > 0

const textsIn = (value: Schema.Json): ReadonlyArray<string> =>
  typeof value === "object" && value !== null
    ? Object.values(value).flatMap(textsIn)
    : [String(value ?? "")]

/** Whether a search finds an item: every word of it is somewhere in the values. */
export const isFound = ({ values }: Pick<Item, "values">, search: string) =>
  hasWords(textsIn(values), search)

export const storeHref = (store: string) => `/stores/${encodeURIComponent(store)}`
/** The page that makes one: no file is called that. */
export const NEW_STORE = "/stores/+new"
export const itemHref = (store: string, item: string) => `${storeHref(store)}/${item}`

const TITLES: ReadonlyArray<string> = ["text", "url", "choice", "number", "date"]

/** The fields an item may be called by. */
export const titlesIn = (fields: SchemaFields) =>
  fields.filter(({ type }) => TITLES.includes(type.kind))

/** The one it is: a file written by hand may name one that is not there. */
export const titleFieldOf = ({ fields, title }: Pick<OwnStore, "fields" | "title">) => {
  const able = titlesIn(fields)
  return able.find(({ name }) => name === title) ?? able[0]
}

/** The title field once the fields are changed: one that is renamed stays it. */
export const titleAfter = (before: OwnStore, fields: SchemaFields): string => {
  const at = before.fields.findIndex(({ name }) => name === before.title)
  const renamed = fields.length === before.fields.length ? fields[at]?.name : undefined
  const isThere = fields.some(({ name }) => name === before.title)
  return titleFieldOf({ fields, title: isThere ? before.title : (renamed ?? "") })?.name ?? ""
}

export const titleOf = (
  store: Pick<OwnStore, "fields" | "title">,
  values: Values,
  otherwise: string,
) => {
  const held = values[titleFieldOf(store)?.name ?? ""]
  const title = typeof held === "string" || typeof held === "number" ? String(held).trim() : ""
  return title === "" ? otherwise : title
}

const shortOf = (value: Schema.Json) => {
  const text = typeof value === "string" ? `“${value}”` : JSON.stringify(value)
  return text.length > 80 ? `${text.slice(0, 80)}…` : text
}

/** What is wrong with values, for the fields of a store. */
export const checkerOf = (fields: SchemaFields, named: NamedSchemas) => {
  const readers = fields.map((field) => ({
    ...field,
    read: readerOf([{ ...field, required: true }], named),
  }))
  return (values: Values): Pick<Item, "problems" | "leftovers"> => ({
    problems: readers.flatMap(({ name, required, read }): Item["problems"] => {
      const value = Object.hasOwn(values, name) ? values[name] : undefined
      if (value === undefined) {
        return required ? [{ field: name, expected: null, held: "" }] : []
      }
      const done = read({ [name]: value })
      if (Result.isSuccess(done)) return []
      // The field is named already; where it is in it is not.
      const [expected = "", at = ""] = done.failure.message.split("\n  at ")
      const within = at.replace(JSON.stringify([name]), "")
      return [
        {
          field: name,
          expected: within === "" ? expected : `${expected} at ${within}`,
          held: shortOf(value),
        },
      ]
    }),
    leftovers: Object.keys(values).filter((name) => !fields.some((field) => field.name === name)),
  })
}

/** `values` with what `patch` says; `null` empties a field. */
export const patched = (values: Values, patch: Values): Values =>
  Object.fromEntries(Object.entries({ ...values, ...patch }).filter(([, value]) => value !== null))
