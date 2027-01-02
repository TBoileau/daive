import type { NamedSchemas, SchemaFields, SchemaType } from "@daive/sdk/schema"
import { schemaNamed } from "@daive/sdk/schema"

/**
 * The text templates, a part of Mustache: `{{ title }}`, `{{ author.name }}`, and for a list, or for
 * what may not be there, `{{#issues}} … {{/issues}}` around what is written for each: its fields,
 * or `{{ . }}`.
 */
const TAG = /\{\{\s*([#/]?)\s*([A-Za-z_][\w.]*|\.)\s*\}\}/g

type Part =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "value"; readonly path: string }
  | { readonly type: "block"; readonly path: string; readonly parts: ReadonlyArray<Part> }

/** Reads a text. It throws, in words, when a block is not closed where it should. */
export const partsOf = (source: string): ReadonlyArray<Part> => {
  const root: Array<Part> = []
  const open: Array<{ readonly path: string; readonly parts: Array<Part> }> = []
  const here = () => open.at(-1)?.parts ?? root
  let from = 0
  // A tag alone on its line leaves no empty line behind it.
  const text = source.replace(/^[ \t]*(\{\{\s*[#/][^{}]*\}\})[ \t]*\r?\n/gm, "$1")
  for (const match of text.matchAll(TAG)) {
    const [whole, mark, path = ""] = match
    if (match.index > from) here().push({ type: "text", text: text.slice(from, match.index) })
    from = match.index + whole.length
    if (mark === "#") open.push({ path, parts: [] })
    else if (mark === "/") {
      const closed = open.pop()
      if (closed?.path !== path) throw new Error(`{{/${path}}} closes nothing.`)
      here().push({ type: "block", ...closed })
    } else here().push({ type: "value", path })
  }
  const [left] = open
  if (left !== undefined) throw new Error(`{{#${left.path}}} is not closed.`)
  if (from < text.length) root.push({ type: "text", text: text.slice(from) })
  return root
}

/** From the nearest thing that has it: inside a block, what is around is still there. */
const readAt = (scopes: ReadonlyArray<unknown>, path: string): unknown => {
  if (path === ".") return scopes[0]
  const [first = "", ...rest] = path.split(".")
  const holder = scopes.find((scope) => isObject(scope) && Object.hasOwn(scope, first))
  return [first, ...rest].reduce<unknown>(
    (value, name) => (isObject(value) && Object.hasOwn(value, name) ? value[name] : undefined),
    holder,
  )
}

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const written = (value: unknown): string =>
  value === undefined || value === null
    ? ""
    : Array.isArray(value) && value.every((one) => typeof one !== "object")
      ? value.join(", ")
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value)

const fillParts = (
  parts: ReadonlyArray<Part>,
  scopes: ReadonlyArray<unknown>,
  say: (text: string) => string,
): string =>
  parts
    .map((part) => {
      if (part.type === "text") return part.text
      const value = readAt(scopes, part.path)
      if (part.type === "value") return say(written(value))
      if (Array.isArray(value)) {
        return value.map((one) => fillParts(part.parts, [one, ...scopes], say)).join("")
      }
      const isThere = value !== undefined && value !== null && value !== false && value !== ""
      return isThere ? fillParts(part.parts, [value, ...scopes], say) : ""
    })
    .join("")

/**
 * `plain`: what is put in is no Markdown, for others wrote it. The title of an issue would else
 * bring a link of its own.
 */
export const fill = (source: string, data: unknown, { plain = false } = {}) =>
  fillParts(partsOf(source), [data], plain ? asPlain : (text) => text)
const asPlain = (text: string) => text.replace(/\s+/g, " ").replace(/[\\`*_[\]<>|~]/g, "\\$&")

type Scope = ReadonlyArray<SchemaFields>

const typeAt = (scopes: Scope, path: string, named: NamedSchemas): SchemaType | undefined => {
  const [first = "", ...rest] = path.split(".")
  const field = scopes.flat().find(({ name }) => name === first)
  return rest.reduce<SchemaType | undefined>((type, name) => {
    // What a JSON value holds is not known.
    if (type === undefined || type.kind === "json") return type
    return fieldsIn(type, named)?.find((one) => one.name === name)?.type
  }, field?.type)
}

const fieldsIn = (type: SchemaType, named: NamedSchemas): SchemaFields | undefined =>
  type.kind === "object"
    ? type.fields
    : type.kind === "ref"
      ? schemaNamed(named, type.to)
      : undefined

/**
 * The first name in `source` that the data do not have; `null` when there is none. It says nothing
 * of what is in a schema it does not know.
 */
export const unknownName = (
  source: string,
  fields: SchemaFields,
  named: NamedSchemas = {},
): string | null => {
  const look = (parts: ReadonlyArray<Part>, scopes: Scope, open: boolean): string | null => {
    for (const part of parts) {
      if (part.type === "text") continue
      const type = part.path === "." ? undefined : typeAt(scopes, part.path, named)
      if (type === undefined && part.path !== "." && !open) return part.path
      if (part.type === "value") continue
      const item = type?.kind === "list" ? type.of : type
      const inside = item === undefined ? undefined : fieldsIn(item, named)
      const isOpen = open || item?.kind === "json" || (item?.kind === "ref" && inside === undefined)
      const found = look(part.parts, inside === undefined ? scopes : [inside, ...scopes], isOpen)
      if (found !== null) return found
    }
    return null
  }
  return look(partsOf(source), [fields], false)
}

/** Every name a text may use, as its editor knows them. */
export const namesIn = (
  fields: SchemaFields,
  named: NamedSchemas = {},
  depth = 0,
): ReadonlyArray<string> => [
  ...new Set([
    ".",
    ...fields.flatMap(({ name, type }) => {
      const item = type.kind === "list" ? type.of : type
      const inside = depth < 4 ? fieldsIn(item, named) : undefined
      const within = inside === undefined ? [] : namesIn(inside, named, depth + 1)
      const block = [name, `#${name}`, `/${name}`]
      return [
        ...block,
        ...within,
        ...(type.kind === "list"
          ? []
          : within.filter((one) => /^\w/.test(one)).map((one) => `${name}.${one}`)),
      ]
    }),
  ]),
]
