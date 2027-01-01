import type { Text } from "@daive/ui/i18n"
import type { SchemaFields } from "../schema/index.ts"

/** A kind of event, and what it says of what happened: what a hook may put conditions on. */
export interface EventKind {
  readonly title: Text
  /** The store what it happens to is in: `issues.issues`. */
  readonly store?: string
  /** What its `data` holds, when it is not an item of a store. */
  readonly data?: SchemaFields
}

/** The events of a plugin, by name; a title alone when there is nothing more to say. */
export type EventKinds = Readonly<Record<string, Text | EventKind>>

export const eventKindOf = (given: Text | EventKind): EventKind =>
  "title" in given ? given : { title: given }
