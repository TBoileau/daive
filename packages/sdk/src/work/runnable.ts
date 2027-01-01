import { Schema } from "effect"
import { Text } from "../i18n/index.ts"
import { SchemaFields } from "../schema/index.ts"

/** Something a person starts: an agent, a script. */
export const Runnable = Schema.Struct({
  /** In its kind: `review`. */
  id: Schema.String,
  name: Schema.String,
  description: Schema.String,
  /** The name of a lucide icon, and a tint of the theme; those of its kind without them. */
  icon: Schema.NullOr(Schema.String),
  tint: Schema.NullOr(Schema.String),
  /** The stores whose items it works on; none when it works on nothing. */
  on: Schema.Array(Schema.String),
  inputs: SchemaFields,
  outputs: SchemaFields,
  /** What it may do through the plugins: `issues.comment`. */
  actions: Schema.Array(Schema.String),
  /** Offered in the menus of what it works on. */
  offered: Schema.Boolean,
  /** Claude may call it as a tool, in a session or an agent, under this name. */
  tool: Schema.NullOr(
    Schema.Struct({ name: Schema.String, effect: Schema.Literals(["read", "write"]) }),
  ),
  href: Schema.String,
  /** A mark of its files: another one, and it is not what was let start by itself. */
  digest: Schema.String,
  /** Why nothing may start it but a person: it runs code whose changes Daive would not see. */
  neverAlone: Schema.NullOr(Text),
})
export type Runnable = typeof Runnable.Type

/** A kind of runnable as it is shown: "Agent". */
export const RunnableKindInfo = Schema.Struct({
  id: Schema.String,
  name: Text,
  icon: Schema.String,
})
export type RunnableKindInfo = typeof RunnableKindInfo.Type

export const RunnableRef = Schema.Struct({ kind: Schema.String, id: Schema.String })
export type RunnableRef = typeof RunnableRef.Type

/** Where something that runs is, as `StateMark` shows it. */
export const WorkState = Schema.Literals([
  "new",
  "working",
  "asksPermission",
  "asksQuestion",
  "asksPlan",
  "idle",
  "asleep",
  "done",
  "failed",
  "stopped",
])
export type WorkState = typeof WorkState.Type
