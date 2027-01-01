import type { ScriptContext } from "@daive/sdk/script"
import { Schema } from "effect"

/** What a script is given besides what it may do. */
export type Given = Pick<ScriptContext, "event" | "item" | "variables"> & {
  readonly inputs: Readonly<Record<string, unknown>>
}

/** What the process of a script is told. */
export type FromDaive =
  | { readonly kind: "start"; readonly file: string; readonly given: Given }
  | {
      readonly kind: "answer"
      readonly id: number
      readonly value: unknown
      readonly problem: string | null
    }

/** What the process of a script says. */
export const FromScript = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("log"), text: Schema.String }),
  Schema.Struct({
    kind: Schema.Literal("act"),
    id: Schema.Number,
    action: Schema.String,
    input: Schema.Unknown,
  }),
  Schema.Struct({ kind: Schema.Literal("end"), value: Schema.Json }),
  Schema.Struct({ kind: Schema.Literal("failed"), problem: Schema.String }),
])
export type FromScript = typeof FromScript.Type
