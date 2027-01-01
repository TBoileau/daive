import { pluginClient } from "@daive/sdk/web"
import { data } from "../../shared/data.ts"

export const client = pluginClient(data)
export const schemasAtom = client.query("ReadSchemas", undefined)
export const variablesAtom = client.query("ReadVariables", undefined)
