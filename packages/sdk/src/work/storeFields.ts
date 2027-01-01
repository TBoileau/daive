import { literal } from "../i18n/index.ts"
import type { SchemaField } from "../schema/index.ts"
import type { StoreField, StoreValue } from "./condition.ts"

/** What a field of a schema is filtered by; nothing for what has no one value. */
export const storeFieldsOf = ({ name, label, type }: SchemaField): ReadonlyArray<StoreField> => {
  const field = { name, label: literal(label ?? name) }
  switch (type.kind) {
    case "text":
    case "markdown":
    case "url":
      return [{ ...field, type: "text" }]
    case "number":
    case "boolean":
    case "date":
      return [{ ...field, type: type.kind }]
    case "choice":
      return [
        {
          ...{ ...field, type: "choice" },
          options: type.options.map((value) => ({ value, label: literal(value) })),
        },
      ]
    case "list":
      return type.of.kind === "text" || type.of.kind === "choice"
        ? [{ ...field, type: "choice" }]
        : []
    default:
      return []
  }
}

/** What a filter reads of `value`, which may be anything: it did not always fit its field. */
export const storeValueOf = (type: StoreField["type"], value: unknown): StoreValue => {
  if (type === "date") {
    const at = typeof value === "string" ? Date.parse(value) : Number.NaN
    return Number.isNaN(at) ? null : at
  }
  if (Array.isArray(value)) return value.map(String)
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? value
    : null
}
