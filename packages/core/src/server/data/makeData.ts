import { Failure } from "@daive/sdk/plugin"
import {
  fieldsOfJsonSchema,
  jsonSchemaOf,
  type NamedSchemas,
  readValue,
  refsOf,
} from "@daive/sdk/schema"
import { openJsonFiles } from "@daive/sdk/server"
import { Effect, Result, Schema } from "effect"
import { Variable } from "../../shared/data.ts"

/** The schemas and the variables of the project, each in its file. */
export const makeData = Effect.fn("makeData")(function* () {
  const schemaFiles = yield* openJsonFiles("schemas", Schema.Json)
  const variableFiles = yield* openJsonFiles("variables", Variable)

  const schemas = Effect.map(schemaFiles.all, ({ found, problems }) => {
    const read = found.map(({ id, file, version, value }) => {
      try {
        return { name: id, file, version, fields: fieldsOfJsonSchema(value) }
      } catch (error) {
        return { file, problem: Failure.from(error).reason }
      }
    })
    return {
      schemas: read.flatMap((one) => (one.fields === undefined ? [] : [one])),
      problems: [...problems, ...read.flatMap((one) => (one.problem === undefined ? [] : [one]))],
    }
  })
  const named = Effect.map(
    schemas,
    (all): NamedSchemas =>
      Object.fromEntries(all.schemas.map(({ name, fields }) => [name, fields])),
  )
  const variables = Effect.map(variableFiles.all, ({ found, problems }) => ({
    variables: found.map(({ id: name, version, value }) => ({ name, version, ...value })),
    problems,
  }))

  return {
    schemas,
    named,
    saveSchema: Effect.fnUntraced(function* (
      name: string,
      fields: NamedSchemas[string],
      was: string | null,
    ) {
      const known = { ...(yield* named), [name]: fields }
      const missing = refsOf(fields).find((ref) => !Object.hasOwn(known, ref))
      if (missing !== undefined) return yield* Failure.of(`There is no schema "${missing}".`)
      // What it points at stays in its own file.
      yield* schemaFiles.put(name, jsonSchemaOf(fields) as Schema.Json, was)
    }),
    removeSchema: Effect.fnUntraced(function* (name: string) {
      const users = (yield* schemas).schemas.filter(
        (one) => one.name !== name && refsOf(one.fields).includes(name),
      )
      if (users.length > 0) {
        return yield* Failure.of(`It is used by ${users.map((one) => one.name).join(", ")}.`)
      }
      yield* schemaFiles.remove(name)
    }),
    variables,
    /** The value of each, by its name. */
    values: Effect.map(variables, (all) =>
      Object.fromEntries(all.variables.map(({ name, value }) => [name, value])),
    ),
    saveVariable: Effect.fnUntraced(function* (
      name: string,
      variable: Variable,
      was: string | null,
    ) {
      const read = readValue(
        [{ name: "value", required: true, type: variable.type }],
        { value: variable.value },
        yield* named,
      )
      if (Result.isFailure(read)) return yield* read.failure
      yield* variableFiles.put(name, variable, was)
    }),
    removeVariable: variableFiles.remove,
  }
})
export type Data = Effect.Success<ReturnType<typeof makeData>>
