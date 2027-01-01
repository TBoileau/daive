import { Schema } from "effect"
import { Text } from "../i18n/index.ts"
import { SchemaFields } from "../schema/index.ts"

/** What a tool may be called: Claude Code takes no other shape. */
export const TOOL_NAME = /^[a-z][a-z0-9_]{0,40}$/

/** What a person says of something that runs: what it takes, gives and may do. */
export const RunnableHead = Schema.Struct({
  name: Schema.NonEmptyString,
  description: Schema.String,
  /** The name of a lucide icon, and of a color of the buttons; those of its kind without them. */
  icon: Schema.NullOr(Schema.String),
  tint: Schema.NullOr(Schema.String),
  /** The stores whose items it works on. */
  on: Schema.Array(Schema.String),
  inputs: SchemaFields,
  outputs: SchemaFields,
  /** `issues.comment` */
  actions: Schema.Array(Schema.String),
  /** Shown in the menus of what it works on. */
  offered: Schema.Boolean,
  tool: Schema.NullOr(
    Schema.Struct({
      name: Schema.String.check(Schema.isPattern(TOOL_NAME)),
      effect: Schema.Literals(["read", "write"]),
    }),
  ),
})
export type RunnableHead = typeof RunnableHead.Type

export const EMPTY_HEAD: RunnableHead = {
  ...{ name: "", description: "", icon: null, tint: null, on: [], inputs: [], outputs: [] },
  ...{ actions: [], offered: true, tool: null },
}

/** One that is kept in a file of the project, as its pages read it. */
export const RunnableFile = Schema.Struct({
  id: Schema.String,
  /** `daive/agents/review.md` */
  file: Schema.String,
  version: Schema.String,
  /** Why only a person may start it. */
  neverAlone: Schema.NullOr(Text),
  ...RunnableHead.fields,
  /** The instructions of an agent, the code of a script. */
  source: Schema.String,
})
export type RunnableFile = typeof RunnableFile.Type
