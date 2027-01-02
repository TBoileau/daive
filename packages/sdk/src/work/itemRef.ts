import { Schema } from "effect"

/** An item, wherever it is named. */
export const ItemRef = Schema.Struct({ store: Schema.String, id: Schema.String })
export type ItemRef = typeof ItemRef.Type
