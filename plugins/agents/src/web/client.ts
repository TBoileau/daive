import { pluginClient } from "@daive/sdk/web"
import { agents } from "../shared/plugin.ts"

export const client = pluginClient(agents)
export const agentsAtom = client.query("ListAgents", undefined)
