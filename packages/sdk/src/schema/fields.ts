import {
  isFieldName,
  schemaIsWhole,
  type SchemaField as UiField,
  type SchemaType as UiType,
} from "@daive/ui/model"
import { Result, Schema } from "effect"
import { Failure } from "../plugin/Failure.ts"

/**
 * What a value may be, as a person describes it: what goes in and out of an agent or a script,
 * what an event carries, what a store holds. The types are those of the editor of `@daive/ui`.
 */
export type SchemaType = UiType
export type SchemaField = UiField
export type SchemaFields = ReadonlyArray<SchemaField>

const Name = Schema.String.check(
  Schema.makeFilter(isFieldName, { expected: "a name of letters, digits and _" }),
)

export const SchemaType: Schema.Codec<SchemaType> = Schema.Union([
  Schema.Struct({
    kind: Schema.Literals(["text", "markdown", "number", "boolean", "date", "url", "json"]),
  }),
  Schema.Struct({ kind: Schema.Literal("choice"), options: Schema.Array(Schema.String) }),
  Schema.Struct({
    kind: Schema.Literal("list"),
    of: Schema.suspend((): Schema.Codec<SchemaType> => SchemaType),
  }),
  Schema.Struct({
    kind: Schema.Literal("object"),
    fields: Schema.Array(Schema.suspend((): Schema.Codec<SchemaField> => SchemaField)),
  }),
  Schema.Struct({ kind: Schema.Literal("ref"), to: Schema.String }),
])

export const SchemaField: Schema.Codec<SchemaField> = Schema.Struct({
  name: Name,
  label: Schema.optional(Schema.String),
  help: Schema.optional(Schema.String),
  required: Schema.Boolean,
  type: SchemaType,
})
export const SchemaFields: Schema.Codec<SchemaFields> = Schema.Array(SchemaField).check(
  Schema.makeFilter(schemaIsWhole, {
    expected: "fields with a name each, choices with options, and at most three levels",
  }),
)

/** The schemas of a project, by name: what a `ref` points at. */
export type NamedSchemas = Readonly<Record<string, SchemaFields>>

/** The one called `name`: `constructor` is not one of them. */
export const schemaNamed = (named: NamedSchemas, name: string): SchemaFields | undefined =>
  Object.hasOwn(named, name) ? named[name] : undefined

/** `Date.parse` takes the 31st of February for the 3rd of March. */
const isDate = (text: string) => {
  const day = /^(\d{4}-\d{2}-\d{2})(T.*)?$/.exec(text)?.[1]
  return (
    day !== undefined &&
    !Number.isNaN(Date.parse(text)) &&
    new Date(Date.parse(day)).toISOString().startsWith(day)
  )
}

const codecOfType = (type: SchemaType, named: NamedSchemas): Schema.Codec<unknown, unknown> => {
  switch (type.kind) {
    case "text":
    case "markdown":
      return Schema.String
    case "number":
      return Schema.Finite
    case "boolean":
      return Schema.Boolean
    case "date":
      return Schema.String.check(
        Schema.makeFilter(isDate, {
          expected: "a date: 2026-01-31",
        }),
      )
    case "url":
      return Schema.String.check(
        Schema.makeFilter((text) => /^https?:\/\//.test(text) && URL.canParse(text), {
          expected: "an address: https://…",
        }),
      )
    case "json":
      return Schema.Json
    case "choice":
      return Schema.Literals(type.options)
    case "list":
      return Schema.Array(codecOfType(type.of, named))
    case "object":
      return codecOf(type.fields, named)
    case "ref":
      // Once it is needed: a schema may hold itself.
      return Schema.suspend(() => {
        const fields = schemaNamed(named, type.to)
        return fields === undefined
          ? (Schema.Never as Schema.Codec<unknown, unknown>)
          : codecOf(fields, named)
      })
  }
}

/** What reads a value that `fields` describe. */
export const codecOf = (
  fields: SchemaFields,
  named: NamedSchemas = {},
): Schema.Codec<unknown, unknown> =>
  Schema.Struct(
    Object.fromEntries(
      fields.map((field) => {
        const codec = codecOfType(field.type, named)
        return [field.name, field.required ? codec : Schema.optionalKey(codec)]
      }),
    ),
  )

/** What gives a value once it is what `fields` describe; what nobody described is left out. */
export const readerOf = (fields: SchemaFields, named: NamedSchemas = {}) => {
  const read = Schema.decodeUnknownResult(codecOf(fields, named))
  return (value: unknown): Result.Result<Readonly<Record<string, Schema.Json>>, Failure> =>
    read(value).pipe(
      // Every type above is made of JSON.
      Result.map((one) => one as Readonly<Record<string, Schema.Json>>),
      Result.mapError((error) => Failure.of(error.message)),
    )
}

export const readValue = (fields: SchemaFields, value: unknown, named: NamedSchemas = {}) =>
  readerOf(fields, named)(value)

/** The names `fields` point at, at any depth. */
export const refsOf = (fields: SchemaFields): ReadonlyArray<string> => {
  const inType = (type: SchemaType): ReadonlyArray<string> =>
    type.kind === "ref"
      ? [type.to]
      : type.kind === "list"
        ? inType(type.of)
        : type.kind === "object"
          ? refsOf(type.fields)
          : []
  return [...new Set(fields.flatMap(({ type }) => inType(type)))]
}
