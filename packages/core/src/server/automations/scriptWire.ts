import type { ScriptContext } from "@daive/sdk/script"
import { Schema } from "effect"

/** What the process of a script is told. */
export type FromDaive =
  | { readonly kind: "start"; readonly file: string; readonly event: ScriptContext["event"] }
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
  Schema.Struct({ kind: Schema.Literal("end"), problem: Schema.NullOr(Schema.String) }),
])
export type FromScript = typeof FromScript.Type
