import { Effect, Schema, SchemaIssue, SchemaTransformation } from "effect"
import { SchemaFields } from "./fields.ts"
import { fieldsOfJsonSchema, jsonSchemaOf } from "./jsonSchema.ts"

/** Fields written as a JSON Schema, which every editor knows. Those they point at stay by name. */
export const WrittenFields = Schema.Json.pipe(
  Schema.decodeTo(
    Schema.toType(SchemaFields),
    SchemaTransformation.transformEffect({
      decode: (written: Schema.Json) =>
        Effect.try({
          try: () => fieldsOfJsonSchema(written),
          catch: (error) => new SchemaIssue.InvalidValue({ message: (error as Error).message }),
        }),
      encode: (fields: SchemaFields) => Effect.succeed(jsonSchemaOf(fields) as Schema.Json),
    }),
  ),
)
