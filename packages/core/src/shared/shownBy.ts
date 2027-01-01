import { referencesIn } from "@daive/sdk/work"
import { Option, Schema } from "effect"
import { Shown, type ThreadEntry } from "./sessions.ts"

const Output = Schema.fromJsonString(
  Schema.Union([Schema.Struct({ shown: Shown }), Schema.Struct({ started: Schema.String })]),
)
const readOutput = Schema.decodeUnknownOption(Output)

/**
 * The template an answer has in the place of a tool it used: the one it chose, or the run it
 * started. `null` for any other tool, and when it failed: what it said is then shown.
 */
export const shownBy = ({
  tool,
  status,
  output,
}: Pick<
  Extract<ThreadEntry, { readonly kind: "tool" }>,
  "tool" | "status" | "output"
>): Shown | null => {
  if (status !== "done" || !/^daive\.(display|draw|launch)$/.test(tool)) return null
  const read = Option.getOrNull(readOutput(output))
  if (read === null) return null
  if ("shown" in read) return read.shown
  const [run] = referencesIn(read.started)
  return run === undefined
    ? null
    : { template: "automations.run", inputs: { run: run.id }, now: "" }
}
