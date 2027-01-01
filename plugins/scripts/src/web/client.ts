import { pluginClient } from "@daive/sdk/web"
import { scripts } from "../shared/plugin.ts"

export const client = pluginClient(scripts)
export const scriptsAtom = client.query("ListScripts", undefined)
