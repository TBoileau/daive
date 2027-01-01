import type { Schema } from "effect"

const WHOLE = /^\{\{\s*([\w.-]+)\s*\}\}$/

/** What an input takes from the event, when it takes it as it is: `data.author`. */
export const takenBy = (value: Schema.Json | undefined): string | null =>
  typeof value === "string" ? (WHOLE.exec(value)?.[1] ?? null) : null
