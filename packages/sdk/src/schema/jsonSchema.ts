import { isFieldName, SCHEMA_MAX_DEPTH } from "@daive/ui/model"
import type { NamedSchemas, SchemaField, SchemaFields, SchemaType } from "./fields.ts"
import { refsOf } from "./fields.ts"

/** A JSON Schema, as Claude and the editors outside read it. */
export type JsonSchema = Readonly<Record<string, unknown>>

const DEFS = "#/$defs/"

const ofType = (type: SchemaType): JsonSchema => {
  switch (type.kind) {
    case "text":
      return { type: "string" }
    case "markdown":
      return { type: "string", format: "markdown" }
    case "date":
      return { type: "string", format: "date" }
    case "url":
      return { type: "string", format: "uri" }
    case "number":
    case "boolean":
      return { type: type.kind }
    case "json":
      return {}
    case "choice":
      return { type: "string", enum: type.options }
    case "list":
      return { type: "array", items: ofType(type.of) }
    case "object":
      return ofFields(type.fields)
    case "ref":
      return { $ref: `${DEFS}${type.to}` }
  }
}

const ofFields = (fields: SchemaFields): JsonSchema => ({
  type: "object",
  properties: Object.fromEntries(
    fields.map(({ name, label, help, type }) => [
      name,
      {
        ...(label === undefined ? {} : { title: label }),
        ...(help === undefined ? {} : { description: help }),
        ...ofType(type),
      },
    ]),
  ),
  required: fields.filter(({ required }) => required).map(({ name }) => name),
  additionalProperties: false,
})

/** `fields` as a JSON Schema, with those of `named` they point at. */
export const jsonSchemaOf = (fields: SchemaFields, named: NamedSchemas = {}): JsonSchema => {
  const defs = new Map<string, JsonSchema>()
  const pending = [...refsOf(fields)]
  for (const name of pending) {
    const found = Object.hasOwn(named, name) ? named[name] : undefined
    if (defs.has(name) || found === undefined) continue
    defs.set(name, ofFields(found))
    pending.push(...refsOf(found))
  }
  return { ...ofFields(fields), ...(defs.size === 0 ? {} : { $defs: Object.fromEntries(defs) }) }
}

/** Where a JSON Schema says something Daive has no word for, and what. */
export class Unreadable extends Error {
  readonly at: string
  constructor(at: string, words: string) {
    super(words)
    this.at = at
  }
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const FORMATS = { markdown: "markdown", date: "date", uri: "url" } as const

/** What each type may say: a word that is dropped would let through what it forbids. */
const WORDS: Readonly<Record<string, ReadonlyArray<string>>> = {
  string: ["enum", "format"],
  array: ["items"],
  object: ["properties", "required", "additionalProperties"],
}
const ALWAYS = ["$schema", "$id", "title", "description", "type"]

const checkWords = (schema: Readonly<Record<string, unknown>>, at: string) => {
  const known =
    "$ref" in schema ? ["$ref"] : "enum" in schema ? ["enum"] : (WORDS[String(schema.type)] ?? [])
  const unread = Object.keys(schema).find((word) => !ALWAYS.includes(word) && !known.includes(word))
  if (unread === "$defs") throw new Unreadable(at, "What it defines is a schema of its own.")
  if (unread !== undefined) throw new Unreadable(at, `No field can say "${unread}".`)
  if (schema.format !== undefined && !Object.hasOwn(FORMATS, String(schema.format))) {
    throw new Unreadable(at, `No field is a "${String(schema.format)}".`)
  }
  if (schema.additionalProperties !== undefined && schema.additionalProperties !== false) {
    throw new Unreadable(at, 'No field can say "additionalProperties".')
  }
}

const typeFrom = (schema: unknown, at: string, depth: number): SchemaType => {
  if (!isRecord(schema)) throw new Unreadable(at, "It is not a JSON Schema.")
  checkWords(schema, at)
  const { $ref: ref, enum: options, type, items, format } = schema
  if (typeof ref === "string") {
    if (!ref.startsWith(DEFS)) throw new Unreadable(at, `It points out of ${DEFS}.`)
    return { kind: "ref", to: ref.slice(DEFS.length) }
  }
  if (Array.isArray(options)) {
    if (!options.every((one) => typeof one === "string")) {
      throw new Unreadable(at, "The values of a choice are texts.")
    }
    if (options.length === 0) throw new Unreadable(at, "A choice needs something to choose.")
    return { kind: "choice", options }
  }
  switch (type) {
    case "string":
      return {
        kind: format === undefined ? "text" : FORMATS[format as keyof typeof FORMATS],
      }
    case "number":
      return { kind: "number" }
    case "boolean":
      return { kind: "boolean" }
    case "array":
      if (isRecord(items) && items.type === "array") {
        throw new Unreadable(`${at}[]`, "A list cannot hold a list.")
      }
      return { kind: "list", of: typeFrom(items, `${at}[]`, depth) }
    case "object":
      if (
        !("properties" in schema) &&
        !("required" in schema) &&
        !("additionalProperties" in schema)
      ) {
        return { kind: "json" }
      }
      if (depth >= SCHEMA_MAX_DEPTH) throw new Unreadable(at, "It is too deep for a form.")
      return { kind: "object", fields: fieldsFrom(schema, at, depth + 1) }
    case undefined:
      return { kind: "json" }
    default:
      throw new Unreadable(at, `"${String(type)}" is no type of a field.`)
  }
}

const fieldsFrom = (
  schema: Readonly<Record<string, unknown>>,
  at: string,
  depth: number,
): SchemaFields => {
  const { properties, required } = schema
  if (!isRecord(properties)) throw new Unreadable(at, 'It has no "properties".')
  return Object.entries(properties).map(([name, of]): SchemaField => {
    const where = at === "" ? name : `${at}.${name}`
    if (!isFieldName(name)) {
      throw new Unreadable(where, "A name is letters, digits and _.")
    }
    const type = typeFrom(of, where, depth)
    const { title, description } = of as Readonly<Record<string, unknown>>
    return {
      name,
      ...(typeof title === "string" ? { label: title } : {}),
      ...(typeof description === "string" ? { help: description } : {}),
      required: Array.isArray(required) && required.includes(name),
      type,
    }
  })
}

/** The fields a JSON Schema describes. Throws `Unreadable` where they cannot say as much. */
export const fieldsOfJsonSchema = (schema: unknown): SchemaFields => {
  if (!isRecord(schema)) throw new Unreadable("", "It is not a JSON Schema.")
  checkWords({ type: "object", ...schema }, "")
  return fieldsFrom(schema, "", 0)
}
