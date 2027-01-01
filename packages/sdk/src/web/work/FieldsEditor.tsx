import { type SchemaByHand, SchemaEditor, type SchemaEditorProps } from "@daive/ui"
import { useMemo } from "react"
import { fieldsOfJsonSchema, jsonSchemaOf, Unreadable } from "../../schema/index.ts"
import { useLoadable } from "../query.ts"
import { schemasAtom } from "./client.ts"

const byHand: SchemaByHand = {
  // What a field points at is not its own to change: it is named, not written out.
  print: (fields) => JSON.stringify(jsonSchemaOf(fields), null, 2),
  read: (text) => {
    try {
      return { fields: fieldsOfJsonSchema(JSON.parse(text)) }
    } catch (error) {
      if (!(error instanceof Error)) throw error
      const at = error instanceof Unreadable && error.at !== "" ? error.at : undefined
      return { problems: [{ at, words: error.message }] }
    }
  },
}

export type FieldsEditorProps = Omit<SchemaEditorProps, "schemas" | "byHand"> & {
  /** The schema being written: a field of it cannot be of itself. */
  readonly of?: string
}

/** Describes values, field by field or as a JSON Schema, with the schemas of the project. */
export const FieldsEditor = ({ of, ...props }: FieldsEditorProps) => {
  const { value } = useLoadable(schemasAtom)
  const schemas = useMemo(
    () =>
      Object.keys(value ?? {})
        .filter((name) => name !== of)
        .map((name) => ({ value: name, label: name })),
    [value, of],
  )
  return <SchemaEditor {...props} schemas={schemas} byHand={byHand} />
}
