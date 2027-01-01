import { Schema } from "effect"

/** A limit of my Claude plan over a stretch of time. */
export const QuotaWindow = Schema.Struct({
  kind: Schema.Literals(["session", "week", "model"]),
  /** The model it counts alone; `null` when it counts them all. */
  model: Schema.NullOr(Schema.String),
  /** From 0 to 100. */
  used: Schema.Number,
  /** When it starts again, in ms since the epoch; `null` when Claude does not say. */
  resetsAt: Schema.NullOr(Schema.Number),
})
export type QuotaWindow = typeof QuotaWindow.Type

export const Quotas = Schema.Struct({
  /** None when they do not apply: with an API key. */
  windows: Schema.Array(QuotaWindow),
  readAt: Schema.Number,
})
export type Quotas = typeof Quotas.Type
