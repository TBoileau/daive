import type { Schema } from "effect"
import { takenBy } from "../../shared/taken.ts"

const HOLE = /\{\{\s*([\w.-]+)\s*\}\}/g

const at = (from: Schema.Json, path: string): Schema.Json =>
  path
    .split(".")
    .reduce<Schema.Json>(
      (value, name) =>
        typeof value === "object" && value !== null && Object.hasOwn(value, name)
          ? ((value as Readonly<Record<string, Schema.Json>>)[name] ?? null)
          : null,
      from,
    )

const asText = (value: Schema.Json) =>
  value === null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value)

/** Takes what an input names of an event: `{{data.author}}` alone keeps its type. */
export const filled = (value: Schema.Json, from: Schema.Json): Schema.Json => {
  if (typeof value === "string") {
    const whole = takenBy(value)
    return whole === null
      ? value.replace(HOLE, (_, path: string) => asText(at(from, path)))
      : at(from, whole)
  }
  if (Array.isArray(value)) return value.map((one: Schema.Json) => filled(one, from))
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).flatMap(([name, one]): ReadonlyArray<[string, Schema.Json]> => {
        const given = filled(one, from)
        // The event does not say it: it is absent, which is not the same as empty.
        return given === null && one !== null ? [] : [[name, given]]
      }),
    )
  }
  return value
}
