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

const FORMATS = { markdown: "markdown", date: "date", "date-time": "date", uri: "url" } as const

const typeFrom = (schema: unknown, at: string): SchemaType => {
  if (!isRecord(schema)) throw new Unreadable(at, "It is not a JSON Schema.")
  const { $ref: ref, enum: options, type, items, format } = schema
  if (typeof ref === "string") {
    if (!ref.startsWith(DEFS)) throw new Unreadable(at, `It points out of ${DEFS}.`)
    return { kind: "ref", to: ref.slice(DEFS.length) }
  }
  if (Array.isArray(options)) {
    if (!options.every((one) => typeof one === "string")) {
      throw new Unreadable(at, "The values of a choice are texts.")
    }
    return { kind: "choice", options }
  }
  switch (type) {
    case "string":
      return {
        kind:
          typeof format === "string" && Object.hasOwn(FORMATS, format)
            ? FORMATS[format as keyof typeof FORMATS]
            : "text",
      }
    case "number":
    case "integer":
      return { kind: "number" }
    case "boolean":
      return { kind: "boolean" }
    case "array":
      return { kind: "list", of: typeFrom(items, `${at}[]`) }
    case "object":
      return isRecord(schema.properties)
        ? { kind: "object", fields: fieldsFrom(schema, at) }
        : { kind: "json" }
    case undefined: {
      const unread = ["anyOf", "oneOf", "allOf", "not", "const"].find((word) => word in schema)
      if (unread !== undefined) throw new Unreadable(at, `"${unread}" has no field for it.`)
      return { kind: "json" }
    }
    default:
      throw new Unreadable(at, `"${String(type)}" is no type of a field.`)
  }
}

const fieldsFrom = (schema: Readonly<Record<string, unknown>>, at: string): SchemaFields => {
  const { properties, required } = schema
  if (!isRecord(properties)) throw new Unreadable(at, 'It has no "properties".')
  return Object.entries(properties).map(([name, of]): SchemaField => {
    const where = at === "" ? name : `${at}.${name}`
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      throw new Unreadable(where, "A name is letters, digits and _.")
    }
    const type = typeFrom(of, where)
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
  return fieldsFrom(schema, "")
}
