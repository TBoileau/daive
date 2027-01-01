import { definePlugin, Failure, FileProblems, reads, WasVersion, writes } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Agent, AgentFile } from "./agent.ts"
import { AgentsMessages } from "./messages.ts"

const byId = { id: Schema.String }

export const agents = definePlugin("agents", {
  name: AgentsMessages.text("agents"),
  description: AgentsMessages.text("description"),
  rpcs: RpcGroup.make(
    Rpc.make("ListAgents", {
      success: Schema.Struct({ found: Schema.Array(AgentFile), problems: FileProblems }),
    }).pipe(reads("The agents of the project, with their instructions.")),
    Rpc.make("SaveAgent", {
      payload: {
        /** `null` for a new one. */
        id: Schema.NullOr(Schema.String),
        was: WasVersion,
        agent: Agent,
      },
      success: Schema.String,
      error: Failure,
    }).pipe(
      writes(
        "Creates an agent, or replaces one. Gives its id. `source` is its instructions, in Markdown: what to do, for a Claude Code nobody talks with. `on` is the stores whose items it works on, `actions` what it may do through the plugins (ListAbilities of work), `tools` those of Claude Code beyond reading. `tool` makes it a tool sessions may call.",
      ),
    ),
    Rpc.make("RemoveAgent", { payload: byId, error: Failure }).pipe(
      writes("Removes the file of an agent."),
    ),
  ),
})
