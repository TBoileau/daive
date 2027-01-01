import { Schema } from "effect"
import { Text } from "../i18n/index.ts"

/** One thing that waits for me, as the home page shows it. */
export const WaitingItem = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  /** Why it waits for me. */
  reason: Text,
  /** The page where I can act. */
  href: Schema.String,
  /** Since when, in ms since the epoch. */
  at: Schema.Number,
})
export type WaitingItem = typeof WaitingItem.Type
