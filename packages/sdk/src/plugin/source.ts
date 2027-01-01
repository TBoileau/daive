import { Schema } from "effect"
import { Text } from "../i18n/index.ts"

/** How fresh what a source gave is. */
export const SourceStatus = Schema.Struct({
  id: Schema.String,
  name: Text,
  /** In ms since the epoch; `null` before the first read. */
  readAt: Schema.NullOr(Schema.Number),
  /** Why it could not be read again. */
  problem: Schema.NullOr(Text),
})
export type SourceStatus = typeof SourceStatus.Type
