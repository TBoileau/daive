import { Schema } from "effect"
import { SchemaFields } from "../schema/index.ts"

const words = Schema.optionalKey(Schema.String)

/** Plain data a template draws as it is, for when no other shows it: what Claude gives. */
export const DrawnContent = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("list"),
    items: Schema.Array(
      Schema.Struct({
        title: Schema.String,
        detail: words,
        /** In a word: "Failed". */
        state: words,
        tone: Schema.optionalKey(
          Schema.Literals(["neutral", "working", "success", "warning", "danger"]),
        ),
        href: words,
      }),
    ),
  }),
  Schema.Struct({
    type: Schema.Literal("table"),
    columns: Schema.Array(Schema.String),
    rows: Schema.Array(Schema.Array(Schema.NullOr(Schema.Union([Schema.String, Schema.Number])))),
  }),
  Schema.Struct({
    type: Schema.Literal("number"),
    value: Schema.Number,
    unit: words,
    label: words,
    /** Those before it and itself, oldest first. */
    history: Schema.optionalKey(Schema.Array(Schema.Number)),
    better: Schema.optionalKey(Schema.Literals(["up", "down"])),
  }),
  Schema.Struct({
    type: Schema.Literal("chart"),
    kind: Schema.Literals(["line", "bar"]),
    categories: Schema.Array(Schema.String),
    series: Schema.Array(
      Schema.Struct({ name: Schema.String, values: Schema.Array(Schema.NullOr(Schema.Number)) }),
    ),
  }),
  Schema.Struct({
    type: Schema.Literal("steps"),
    steps: Schema.Array(
      Schema.Struct({
        title: Schema.String,
        state: Schema.Literals(["waiting", "working", "done", "failed"]),
        detail: words,
      }),
    ),
  }),
  /** In Markdown. */
  Schema.Struct({ type: Schema.Literal("text"), text: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("links"),
    links: Schema.Array(
      Schema.Struct({ title: Schema.String, href: Schema.String, detail: words }),
    ),
  }),
  Schema.Struct({ type: Schema.Literal("image"), src: Schema.String, alt: Schema.String }),
  /** `2026-02-14T18:00` */
  Schema.Struct({ type: Schema.Literal("deadline"), at: Schema.String, label: words }),
  /** I pick one of them, and who shows it is told. */
  Schema.Struct({
    type: Schema.Literal("comparison"),
    choices: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        summary: words,
        pros: Schema.optionalKey(Schema.Array(Schema.String)),
        cons: Schema.optionalKey(Schema.Array(Schema.String)),
        advised: Schema.optionalKey(Schema.Boolean),
      }),
    ),
  }),
  /** I fill it, and who shows it is given what I wrote. */
  Schema.Struct({ type: Schema.Literal("form"), fields: SchemaFields, submit: words }),
])
export type DrawnContent = typeof DrawnContent.Type
