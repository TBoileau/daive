import { defineServerPlugin } from "@daive/sdk/server"
import { data } from "../../shared/data.ts"
import type { Data } from "./makeData.ts"

/** What answers the pages of the schemas and the variables. */
export const dataPlugin = (kept: Data) =>
  defineServerPlugin(data, () =>
    data.rpcs.toLayer({
      ReadSchemas: () => kept.schemas,
      SaveSchema: ({ name, fields, was }) => kept.saveSchema(name, fields, was),
      RemoveSchema: ({ name }) => kept.removeSchema(name),
      ReadVariables: () => kept.variables,
      SaveVariable: ({ name, was, ...variable }) => kept.saveVariable(name, variable, was),
      RemoveVariable: ({ name }) => kept.removeVariable(name),
    }),
  )
