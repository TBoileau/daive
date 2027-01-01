import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure, FileProblems, reads, WasVersion, writes } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { ScriptsMessages } from "./messages.ts"
import { Script, ScriptFile } from "./script.ts"

const byId = { id: Schema.String }

export const scripts = definePlugin("scripts", {
  name: ScriptsMessages.text("scripts"),
  description: ScriptsMessages.text("description"),
  rpcs: RpcGroup.make(
    Rpc.make("ListScripts", {
      success: Schema.Struct({ found: Schema.Array(ScriptFile), problems: FileProblems }),
    }).pipe(reads("The scripts of the project, with their code.")),
    Rpc.make("SaveScript", {
      payload: {
        /** `null` for a new one. */
        id: Schema.NullOr(Schema.String),
        was: WasVersion,
        script: Script,
      },
      success: Schema.String,
      error: Failure,
    }).pipe(
      writes(
        'Creates a script, or replaces one. Gives its id. `source` is TypeScript that Node runs by removing the types: `import { defineScript } from "@daive/sdk/script"`, then `export default defineScript(async ({ inputs, item, event, variables, act, log }) => …)`. It gives back what `outputs` describe. `act("issues.comment", { … })` does one of its `actions` (ListAbilities of work says which exist and what they take). `tool` makes it a tool sessions may call.',
      ),
    ),
    Rpc.make("RemoveScript", { payload: byId, error: Failure }).pipe(
      writes("Removes the file of a script."),
    ),
    // Mine alone: Dave starts one as it starts everything else, where what I never allow is held.
    Rpc.make("TryScript", {
      payload: { ...byId, inputs: Schema.Record(Schema.String, Schema.Json) },
      success: Schema.Struct({
        /** The page of its run. */
        href: Schema.String,
        gave: Schema.Json,
        problem: Schema.NullOr(Text),
      }),
      error: Failure,
    }),
  ),
})
