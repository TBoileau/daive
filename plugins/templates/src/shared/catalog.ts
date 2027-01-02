import { literal, type Text } from "@daive/sdk/i18n"
import {
  isOfDaive,
  type TemplateInfo,
  type TemplateInput,
  type TemplateInputs,
  TemplatePlace,
  TemplateSize,
  type TemplateValues,
} from "@daive/sdk/plugin"
import type { SchemaFields, SchemaType } from "@daive/sdk/schema"
import {
  Conditions,
  type Gathered,
  type ItemRead,
  type StoreField,
  type StoreInfo,
  type StoreItem,
  type StoreValue,
  saidOf,
  textsOf,
} from "@daive/sdk/work"
import { isFieldName } from "@daive/ui/model"
import { Schema } from "effect"
import { TemplatesMessages } from "./messages.ts"

const words = TemplatesMessages.text

/** What one of mine is called in the catalog: `templates.milestone`. */
export const catalogId = (id: string) => `templates.${id}`

/** What the code and the reads know something by. */
const Name = Schema.String.check(Schema.makeFilter(isFieldName))
const asked = {
  name: Name,
  label: Schema.NonEmptyString,
  help: Schema.optionalKey(Schema.String),
}
const ofDaive = {
  ...asked,
  optional: Schema.optionalKey(Schema.Boolean),
  /** Said once in a space, for all that it shows. */
  once: Schema.optionalKey(Schema.Boolean),
}

/** What the template asks for, as its file says it. */
export const AskedInput = Schema.Union([
  /** One thing that is cited: `of` is `issue`, `pr`, `linear-user`. */
  Schema.Struct({ ...ofDaive, kind: Schema.Literal("reference"), of: Schema.String }),
  Schema.Struct({ ...ofDaive, kind: Schema.Literal("view"), store: Schema.String }),
  Schema.Struct({
    ...ofDaive,
    kind: Schema.Literal("value"),
    store: Schema.String,
    field: Schema.String,
  }),
  Schema.Struct({ ...asked, kind: Schema.Literal("toggle"), initial: Schema.Boolean }),
  Schema.Struct({
    ...asked,
    kind: Schema.Literal("number"),
    ...{ initial: Schema.Number, min: Schema.Number, max: Schema.Number },
  }),
  Schema.Struct({ ...asked, kind: Schema.Literal("text"), initial: Schema.String }),
  Schema.Struct({
    ...asked,
    kind: Schema.Literal("choice"),
    initial: Schema.String,
    options: Schema.Array(Schema.String),
  }),
])
export type AskedInput = typeof AskedInput.Type

/** Items it shows. `view`, `id` and the values of the conditions may be an input: `{{ milestone }}`. */
export const CatalogRead = Schema.Struct({
  name: Name,
  store: Schema.String,
  view: Schema.optionalKey(Schema.String),
  conditions: Schema.optionalKey(Conditions),
  id: Schema.optionalKey(Schema.String),
  tiedTo: Schema.optionalKey(Schema.String),
  most: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000 }))),
})
export type CatalogRead = typeof CatalogRead.Type

/** What makes a template one of the catalog, placed wherever those of the plugins are. */
export const Catalog = Schema.Struct({
  /** For Claude, which picks it: when it is the one to show. */
  when: Schema.String,
  inputs: Schema.Array(AskedInput),
  reads: Schema.Array(CatalogRead),
  /** The actions of the plugins it has a button for: `issues.comment`. */
  actions: Schema.Array(Schema.String),
  /** Everywhere without it. */
  places: Schema.optionalKey(Schema.Array(TemplatePlace)),
  /** The one it is shown in the place of. */
  insteadOf: Schema.optionalKey(Schema.String),
  /** What it takes when it is added, in the cells of a grid of twelve columns. */
  size: Schema.optionalKey(TemplateSize),
})
export type Catalog = typeof Catalog.Type

export const EMPTY_CATALOG: Catalog = { when: "", inputs: [], reads: [], actions: [] }

export const MOST = 100

/** The names the data have besides those of the reads. */
export const TAKEN: ReadonlyArray<string> = ["inputs", "totals"]

const ofCatalog = ({ name: _, label, help, ...input }: AskedInput): TemplateInput => {
  const said = { label: literal(label), ...(help === undefined ? {} : { help: literal(help) }) }
  return input.kind === "choice"
    ? {
        ...{ ...input, ...said },
        options: input.options.map((value) => ({ value, label: literal(value) })),
      }
    : { ...input, ...said }
}

export const inputsOf = ({ inputs }: Pick<Catalog, "inputs">): TemplateInputs =>
  Object.fromEntries(inputs.map((input) => [input.name, ofCatalog(input)]))

/**
 * The inputs of another template as mine would ask for them, to take its place. What only another
 * piece of code gives, and a list, are left out: mine has nothing like it.
 */
export const askedLike = (
  { inputs }: Pick<TemplateInfo, "inputs">,
  say: (text: Text) => string,
): ReadonlyArray<AskedInput> =>
  Object.entries(inputs).flatMap(([name, input]): ReadonlyArray<AskedInput> => {
    if (input.kind === "content" || input.kind === "list") return []
    const { help: hint, ...kept } = input
    const help = hint === undefined ? {} : { help: say(hint) }
    const said = { name, label: say(input.label), ...help }
    if (isOfDaive(kept)) {
      return [{ ...kept, ...said }]
    }
    if (kept.kind === "choice") {
      const options = kept.options.map(({ value }) => value)
      return [{ ...said, kind: kept.kind, initial: kept.initial, options }]
    }
    if (kept.kind === "number") {
      const { kind, initial, min, max } = kept
      return [{ ...said, kind, initial, min, max }]
    }
    if (kept.kind === "toggle") return [{ ...said, kind: kept.kind, initial: kept.initial }]
    return [{ ...said, kind: kept.kind, initial: kept.initial }]
  })

const INPUT = /\{\{\s*(\w+)\s*\}\}/g
/** `written` with the inputs in it: an empty text for one that has nothing. */
const filledWith = (written: string, values: TemplateValues) =>
  written.replace(INPUT, (_, name: string) => {
    const value = Object.hasOwn(values, name) ? values[name] : undefined
    return value === undefined || value === null ? "" : String(value)
  })
const namedIn = (written: string) => [...written.matchAll(INPUT)].map(([, name = ""]) => name)

/** The same once one of its inputs is called otherwise: what it reads with it follows. */
export const renamedInput = (catalog: Catalog, from: string, to: string): Catalog => {
  if (from === to) return catalog
  const other = (written: string) =>
    written.replace(INPUT, (tag, name: string) => (name === from ? `{{ ${to} }}` : tag))
  return {
    ...catalog,
    reads: catalog.reads.map(({ view, id, conditions, ...read }) => ({
      ...read,
      ...(view === undefined ? {} : { view: other(view) }),
      ...(id === undefined ? {} : { id: other(id) }),
      ...(conditions === undefined
        ? {}
        : {
            conditions: conditions.map((one) => ({ ...one, values: one.values.map(other) })),
          }),
    })),
  }
}

/** The same once a read is called otherwise: those tied to it still are. */
export const renamedRead = (
  reads: ReadonlyArray<CatalogRead>,
  from: string,
  to: string,
): ReadonlyArray<CatalogRead> =>
  from === to ? reads : reads.map((one) => (one.tiedTo === from ? { ...one, tiedTo: to } : one))

/** What to ask the stores, once its inputs are known. A condition on an empty one asks nothing. */
export const readsOf = (
  { reads }: Pick<Catalog, "reads">,
  values: TemplateValues,
): ReadonlyArray<ItemRead> =>
  reads.map(({ view: written, id, conditions = [], most = MOST, ...read }) => {
    const view = filledWith(written ?? "", values)
    return {
      ...read,
      most,
      conditions: saidOf(
        conditions.map((condition) => ({
          ...condition,
          values: condition.values
            .map((value) => filledWith(value, values))
            .filter((value) => value !== ""),
        })),
      ),
      ...(view === "" ? {} : { view }),
      // An empty one is that of nothing: all of them would be shown.
      ...(id === undefined ? {} : { id: filledWith(id, values) }),
    }
  })

/** What the fields of an item say in words. */
export interface Words {
  readonly text: (text: Text) => string
  readonly number: (value: number) => string
  readonly date: (at: number) => string
  readonly yesNo: (value: boolean) => string
}

const wordsIn = (field: StoreField, value: StoreValue, say: Words): string =>
  value === null
    ? ""
    : typeof value === "boolean"
      ? say.yesNo(value)
      : typeof value === "number"
        ? say[field.type === "date" ? "date" : "number"](value)
        : textsOf(field, value).map(say.text).join(", ")

/** A choice is always a list: an item may hold several, and its store does not say it. */
const valueIn = ({ type }: StoreField, value: StoreValue) => {
  if (type === "choice")
    return [value ?? []]
      .flat()
      .map(String)
      .filter((one) => one !== "")
  // A store of mine keeps what was written before its field was of this type: it is not told.
  const is = type === "number" || type === "date" ? "number" : type === "boolean" ? type : "string"
  return typeof value === is ? value : null
}

const itemIn = (
  { id, key, title, href, over = false, values }: StoreItem,
  fields: ReadonlyArray<StoreField>,
  say: Words,
) => {
  const held = fields.map((field) => [field, values[field.name] ?? null] as const)
  return {
    ...{ id, title, href, over },
    ...(key === undefined ? {} : { key }),
    values: Object.fromEntries(
      held.flatMap(([field, value]) => {
        const told = valueIn(field, value)
        return told === null ? [] : [[field.name, told]]
      }),
    ),
    words: Object.fromEntries(
      held.map(([field, value]) => [field.name, wordsIn(field, value, say)]),
    ),
  }
}

/** What a template of the catalog is drawn with. */
export const dataOf = (
  { reads }: Pick<Catalog, "reads">,
  values: TemplateValues,
  gathered: Gathered,
  stores: ReadonlyArray<StoreInfo>,
  say: Words,
): Readonly<Record<string, unknown>> => ({
  inputs: Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null)),
  totals: Object.fromEntries(reads.map(({ name }) => [name, gathered[name]?.total ?? 0])),
  ...Object.fromEntries(
    reads.map(({ name, store }) => {
      const fields = stores.find(({ id }) => id === store)?.fields ?? []
      return [name, (gathered[name]?.items ?? []).map((item) => itemIn(item, fields, say))]
    }),
  ),
})

const field = (name: string, type: SchemaType, label?: string, required = true) => ({
  ...{ name, required, type },
  ...(label === undefined ? {} : { label }),
})
const TEXT = { kind: "text" } as const
const ofField = ({ type }: StoreField): SchemaType =>
  type === "choice"
    ? { kind: "list", of: TEXT }
    : type === "number" || type === "date"
      ? { kind: "number" }
      : type === "boolean"
        ? { kind: type }
        : TEXT
const ofInput = (input: AskedInput): SchemaType =>
  input.kind === "toggle"
    ? { kind: "boolean" }
    : input.kind === "number"
      ? { kind: "number" }
      : input.kind === "choice"
        ? { kind: "choice", options: input.options }
        : TEXT

/** The same, described: for the types of its code, and the names a text may use. */
export const fieldsIn = (
  { inputs, reads }: Pick<Catalog, "inputs" | "reads">,
  stores: ReadonlyArray<StoreInfo>,
  text: (text: Text) => string = () => "",
): SchemaFields => [
  field("inputs", {
    kind: "object",
    fields: inputs.map((input) =>
      field(
        input.name,
        ofInput(input),
        input.label,
        !("optional" in input && input.optional === true),
      ),
    ),
  }),
  field(
    "totals",
    { kind: "object", fields: reads.map(({ name }) => field(name, { kind: "number" })) },
    "How many there are of each, those that are not given included",
  ),
  ...reads.map(({ name, store: id }) => {
    const fields = stores.find((one) => one.id === id)?.fields ?? []
    return field(name, {
      kind: "list",
      of: {
        kind: "object",
        fields: [
          field("id", TEXT),
          field("key", TEXT, "What people say it by: ENG-12", false),
          field("title", TEXT),
          field("href", TEXT, "Its page in Daive"),
          field("over", { kind: "boolean" }, "Nothing is left to do on it"),
          field(
            "values",
            {
              kind: "object",
              fields: fields.map((one) =>
                field(one.name, ofField(one), text(one.label), one.type === "choice"),
              ),
            },
            "What it holds, to compare",
          ),
          field(
            "words",
            {
              kind: "object",
              fields: fields.map((one) => field(one.name, TEXT, text(one.label))),
            },
            "The same, to read",
          ),
        ],
      },
    })
  }),
]

/** The first thing that is wrong in it; `null` when there is none. */
export const catalogProblem = (
  { inputs, reads }: Catalog,
  stores: ReadonlyArray<StoreInfo>,
): Text | null => {
  const names = inputs.map(({ name }) => name)
  const twice = [names, reads.map(({ name }) => name)]
    .flatMap((some) => some.filter((name, index) => some.indexOf(name) !== index))
    .at(0)
  if (twice !== undefined) return words("nameTwice", { name: twice })
  for (const input of inputs) {
    if (input.kind === "choice" && !input.options.includes(input.initial)) {
      return words("choiceWithout", { name: input.name })
    }
    if (input.kind !== "view" && input.kind !== "value") continue
    const store = stores.find(({ id }) => id === input.store)
    if (store === undefined) return words("noStore", { store: input.store })
    if (input.kind === "value" && !store.fields.some(({ name }) => name === input.field)) {
      return words("noStoreField", { store: input.store, field: input.field })
    }
  }
  const before: Array<string> = []
  for (const { name, store: id, view = "", id: one = "", conditions = [], tiedTo } of reads) {
    if (TAKEN.includes(name)) return words("nameTaken", { name })
    const store = stores.find((one) => one.id === id)
    if (store === undefined) return words("noStore", { store: id })
    const unknown = conditions.find(
      (condition) => !store.fields.some(({ name }) => name === condition.field),
    )
    if (unknown !== undefined) return words("noStoreField", { store: id, field: unknown.field })
    const missing = [view, one, ...conditions.flatMap(({ values }) => values)]
      .flatMap(namedIn)
      .find((input) => !names.includes(input))
    if (missing !== undefined) return words("noInput", { name: missing })
    if (tiedTo !== undefined && !before.includes(tiedTo)) {
      return words("tiedToNothing", { name, to: tiedTo })
    }
    before.push(name)
  }
  return null
}
