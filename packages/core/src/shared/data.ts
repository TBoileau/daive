import { definePlugin, Failure, FileProblems, reads, WasVersion, writes } from "@daive/sdk/plugin"
import { SchemaFields, SchemaType } from "@daive/sdk/schema"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { DataMessages } from "./dataMessages.ts"

/** How a schema or a variable is called, wherever it is pointed at. */
export const DATA_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/
const Name = Schema.String.check(Schema.isPattern(DATA_NAME))

export const Variable = Schema.Struct({
  help: Schema.String,
  type: SchemaType,
  value: Schema.Json,
})
export type Variable = typeof Variable.Type

export const schemaHref = (name: string) => `/schemas/${encodeURIComponent(name)}`

/** Schemas and variables of the project: part of the core, built as any plugin. */
export const data = definePlugin("data", {
  name: DataMessages.text("data"),
  description: DataMessages.text("description"),
  rpcs: RpcGroup.make(
    Rpc.make("ReadSchemas", {
      success: Schema.Struct({
        schemas: Schema.Array(
          Schema.Struct({
            name: Schema.String,
            file: Schema.String,
            version: Schema.String,
            fields: SchemaFields,
          }),
        ),
        problems: FileProblems,
      }),
    }).pipe(reads("The schemas of the project, with their fields, and the files that are wrong.")),
    Rpc.make("SaveSchema", {
      payload: { name: Name, fields: SchemaFields, was: WasVersion },
      error: Failure,
    }).pipe(writes("Creates a schema, or replaces all the fields of one.")),
    Rpc.make("RemoveSchema", { payload: { name: Name }, error: Failure }).pipe(writes()),
    Rpc.make("ReadVariables", {
      success: Schema.Struct({
        variables: Schema.Array(
          Schema.Struct({ name: Schema.String, version: Schema.String, ...Variable.fields }),
        ),
        problems: FileProblems,
      }),
    }).pipe(reads("The variables of the project, with their values.")),
    Rpc.make("SaveVariable", {
      payload: { name: Name, ...Variable.fields, was: WasVersion },
      error: Failure,
    }).pipe(
      writes("Creates a variable, or replaces one. It goes in git: never a secret in a value."),
    ),
    Rpc.make("RemoveVariable", { payload: { name: Name }, error: Failure }).pipe(writes()),
  ),
})
