import { Schema } from "effect"
import { isLiteral, Text } from "../i18n/index.ts"
import { WorkState } from "./runnable.ts"
import { hasWords } from "./words.ts"

/** What starts a reference: `issue` in `@issue/DAIVE-25`. */
export const PREFIX = /^[a-z][a-z0-9-]*$/

/** A kind of thing people and Claude point at in a conversation. */
export const ReferenceKindInfo = Schema.Struct({
  /** Singular, and of one owner. */
  prefix: Schema.String.check(Schema.isPattern(PREFIX)),
  /** "Issue" */
  name: Text,
  /** The name of a lucide icon. */
  icon: Schema.String,
})
export type ReferenceKindInfo = typeof ReferenceKindInfo.Type

/** One thing of a kind, as a list of them shows it. */
export const Reference = Schema.Struct({
  prefix: Schema.String,
  /** What is written after the prefix: `DAIVE-25`. */
  id: Schema.String,
  /** The id its page and templates ask it by, when it is not the one it is cited by. */
  whole: Schema.optionalKey(Schema.String),
  title: Schema.String,
  /** What tells it apart from those that look like it: "In progress". */
  detail: Schema.NullOr(Text),
  /** Of what runs, or may. */
  state: Schema.NullOr(WorkState),
  /** Those of its kind without them. */
  icon: Schema.NullOr(Schema.String),
  tint: Schema.NullOr(Schema.String),
  /** Its page, which opens beside the conversation. */
  href: Schema.String,
})
export type Reference = typeof Reference.Type

/** What ends a reference in a sentence, so what an id cannot hold as it is. */
const ENDS = /[\s%()[\]{}<>"'`*~“”‘’«»…]|[.,;:!?]+$/g
const escaped = (one: string) =>
  [...new TextEncoder().encode(one)]
    .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`)
    .join("")

/** As it is typed: `@issue/DAIVE-25`. */
export const writtenAs = ({ prefix, id }: Pick<Reference, "prefix" | "id">) =>
  `@${prefix}/${id.replace(ENDS, escaped)}`

const unescaped = (id: string) => {
  try {
    return decodeURIComponent(id)
  } catch {
    return id
  }
}

/** What a text points at, and where; `prefix` may be of no kind: it is then a folder. */
export const referencesIn = (text: string) =>
  [
    ...text.matchAll(
      /(?<![\w@/.-])@([a-z][a-z0-9-]*)\/([^\s()[\]{}<>"'`*~“”‘’«»…]*[^\s()[\]{}<>"'`*~“”‘’«»….,;:!?])/g,
    ),
  ].map(({ index, 0: whole, 1: prefix = "", 2: id = "" }) => ({
    ...{ prefix, id: unescaped(id) },
    ...{ from: index, to: index + whole.length },
  }))

/**
 * Those of which every word typed is in the name, the ones that start with it first. What tells them
 * apart counts when it is as someone wrote it: the words of Daive are known to the page alone.
 */
export const searchReferences = (
  all: ReadonlyArray<Reference>,
  typed: string,
  most: number,
): ReadonlyArray<Reference> => {
  const asked = unescaped(typed).trim().toLowerCase()
  const first: Array<Reference> = []
  const then: Array<Reference> = []
  for (const one of all) {
    const [id, title] = [one.id.toLowerCase(), one.title.toLowerCase()]
    const detail = one.detail !== null && isLiteral(one.detail) ? one.detail.literal : ""
    if (one.whole?.toLowerCase() === asked) return [one]
    if (id.startsWith(asked) || title.startsWith(asked)) first.push(one)
    else if (hasWords([id, title, detail], asked)) then.push(one)
  }
  return [...first, ...then].slice(0, most)
}
