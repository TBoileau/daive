import { defineServerPlugin, serveRunnableFiles } from "@daive/sdk/server"
import { Effect } from "effect"
import { AGENT, AgentHead, agentHref, INITIAL } from "../shared/agent.ts"
import { AgentsMessages } from "../shared/messages.ts"
import { agents } from "../shared/plugin.ts"

/** What answers the pages of the agents, and runs them: each is a file of `daive/agents`. */
export const answers = () =>
  agents.rpcs.toLayer(
    Effect.gen(function* () {
      const files = yield* serveRunnableFiles({
        ...{ id: AGENT, name: AgentsMessages.text("agent"), icon: "bot" },
        ...{ folder: "agents", extension: ".md", more: AgentHead, initial: INITIAL },
        href: agentHref,
        run: ({ source, model, tools, outputs }, { claude }) =>
          claude({ instructions: source, model, tools, outputs }),
      })
      return {
        ListAgents: () => files.all,
        SaveAgent: ({ id, was, agent }) => files.save(id, was, agent),
        RemoveAgent: ({ id }) => files.remove(id),
      }
    }),
  )

export default defineServerPlugin(agents, answers)
