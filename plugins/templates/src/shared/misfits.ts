import type { Text } from "@daive/sdk/i18n"
import {
  type NamedSchemas,
  type SchemaFields,
  type SchemaType,
  schemaNamed,
} from "@daive/sdk/schema"
import { TemplatesMessages } from "./messages.ts"

const words = TemplatesMessages.text

/** What is read as a text too. */
const TEXTS = new Set<SchemaType["kind"]>(["text", "markdown", "url", "date", "choice"])

interface Pair {
  readonly given: SchemaType
  readonly wanted: SchemaType
}

/**
 * What of `wanted` a value described by `given` may lack, by its path. A schema that is not in
 * `named` says nothing: the data themselves are read before they are shown.
 */
export const misfits = (
  given: SchemaFields,
  wanted: SchemaFields,
  named: NamedSchemas = {},
  path = "",
  seen: ReadonlyArray<string> = [],
): ReadonlyArray<Text> =>
  wanted.flatMap((field) => {
    const at = `${path}${field.name}`
    const found = given.find(({ name }) => name === field.name)
    if (found === undefined) return field.required ? [words("misfitAbsent", { field: at })] : []
    if (field.required && !found.required) return [words("misfitOptional", { field: at })]
    return inType({ given: found.type, wanted: field.type }, named, at, seen)
  })

const inType = (
  { given, wanted }: Pair,
  named: NamedSchemas,
  at: string,
  seen: ReadonlyArray<string>,
): ReadonlyArray<Text> => {
  if (given.kind === "ref" && wanted.kind === "ref" && given.to === wanted.to) return []
  if (given.kind === "ref" || wanted.kind === "ref") {
    const pair = JSON.stringify([given, wanted])
    const [from, to] = [opened(given, named), opened(wanted, named)]
    // A schema may hold itself.
    if (from === null || to === null || seen.includes(pair)) return []
    return inType({ given: from, wanted: to }, named, at, [...seen, pair])
  }
  if (wanted.kind === "json") return []
  if (wanted.kind === "list" && given.kind === "list") {
    return inType({ given: given.of, wanted: wanted.of }, named, `${at}[]`, seen)
  }
  if (wanted.kind === "object" && given.kind === "object") {
    return misfits(given.fields, wanted.fields, named, `${at}.`, seen)
  }
  const fits =
    wanted.kind === "text" || wanted.kind === "markdown"
      ? TEXTS.has(given.kind)
      : wanted.kind === "choice" && given.kind === "choice"
        ? given.options.every((option) => wanted.options.includes(option))
        : wanted.kind === given.kind
  return fits ? [] : [words("misfitType", { field: at })]
}

const opened = (type: SchemaType, named: NamedSchemas): SchemaType | null => {
  if (type.kind !== "ref") return type
  const fields = schemaNamed(named, type.to)
  return fields === undefined ? null : { kind: "object", fields }
}
