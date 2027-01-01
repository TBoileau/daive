import { emptyValueOf, type FieldDescriptor } from "@daive/ui"
import type { Setting, SettingsSpec } from "../../plugin/index.ts"
import {
  type NamedSchemas,
  type SchemaField,
  type SchemaFields,
  type SchemaType,
  schemaNamed,
} from "../../schema/index.ts"

/** A schema that holds itself would be drawn for ever. */
const DEEPEST = 4

type Base = Pick<FieldDescriptor, "name" | "label" | "help" | "required">

const ofType = (
  base: Base,
  type: SchemaType,
  named: NamedSchemas,
  depth: number,
): FieldDescriptor => {
  switch (type.kind) {
    case "text":
    case "url":
      return { ...base, kind: type.kind }
    case "date":
      return { ...base, kind: "text", placeholder: "2026-01-31" }
    case "markdown":
      return { ...base, kind: "markdown" }
    case "number":
      return { ...base, kind: "number" }
    case "boolean":
      return { ...base, kind: "toggle" }
    case "json":
      return { ...base, kind: "json" }
    case "choice":
      return { ...base, kind: "select", options: optionsOf(type.options) }
    case "list":
      if (type.of.kind === "text") return { ...base, kind: "list", item: "text" }
      if (type.of.kind === "choice") {
        return { ...base, kind: "pick", many: true, options: optionsOf(type.of.options) }
      }
      return {
        ...base,
        kind: "array",
        item: ofType({ name: "item", label: "", required: true }, type.of, named, depth + 1),
      }
    case "object":
      return depth >= DEEPEST
        ? { ...base, kind: "json" }
        : { ...base, kind: "object", fields: ofFields(type.fields, named, depth + 1) }
    case "ref": {
      const fields = schemaNamed(named, type.to)
      return fields === undefined || depth >= DEEPEST
        ? { ...base, kind: "json" }
        : { ...base, kind: "object", fields: ofFields(fields, named, depth + 1) }
    }
  }
}

const optionsOf = (values: ReadonlyArray<string>) =>
  values.map((value) => ({ value, label: value }))

const ofFields = (
  fields: SchemaFields,
  named: NamedSchemas,
  depth: number,
): ReadonlyArray<FieldDescriptor> =>
  fields.map(({ name, label, help, required, type }: SchemaField) =>
    ofType(
      { name, label: label ?? name, required, ...(help === undefined ? {} : { help }) },
      type,
      named,
      depth,
    ),
  )

/** The form of a value that `fields` describe, as `SchemaFields` of `@daive/ui` draws it. */
export const descriptorsOf = (fields: SchemaFields, named: NamedSchemas = {}) =>
  ofFields(fields, named, 0)

/**
 * What was filled in, without what was left empty: an emptied field holds `""`, which is a text
 * like any other to who reads it. What is required and was not touched is what its form shows: a
 * toggle says no, a list is empty.
 */
export const filledIn = (
  fields: SchemaFields,
  values: Readonly<Record<string, unknown>>,
  drawn: ReadonlyArray<FieldDescriptor> = descriptorsOf(fields),
) =>
  given(fields, {
    ...Object.fromEntries(
      drawn.filter(({ required }) => required).map((field) => [field.name, emptyValueOf(field)]),
    ),
    ...Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null)),
  })

/** Whether its JSON is not finished: its text is what is given until it can be read. */
export const isUnfinished = (
  { name, type }: SchemaField,
  values: Readonly<Record<string, unknown>>,
) => {
  const value = values[name]
  if (type.kind !== "json" || typeof value !== "string" || !/^\s*[[{"]/.test(value)) return false
  try {
    JSON.parse(value)
    return false
  } catch {
    return true
  }
}

const without = (value: object, names: ReadonlyArray<string>) =>
  Object.fromEntries(Object.entries(value).filter(([name]) => !names.includes(name)))

const given = (
  fields: SchemaFields,
  values: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> =>
  Object.fromEntries(
    fields.flatMap(({ name, type, required }) => {
      const value = values[name]
      if (value === undefined || value === null || value === "") return []
      if (type.kind !== "object" || typeof value !== "object") return [[name, value]]
      const held = {
        // What no field describes is not shown, so it must not go unseen.
        ...without(
          value,
          type.fields.map((field) => field.name),
        ),
        ...given(type.fields, value as Readonly<Record<string, unknown>>),
      }
      return required || Object.keys(held).length > 0 ? [[name, held]] : []
    }),
  )

/** The field of one setting. */
export const ofSetting = (name: string, setting: Setting): FieldDescriptor => {
  const base = {
    name,
    label: setting.label,
    required: false,
    ...(setting.help === undefined ? {} : { help: setting.help }),
  }
  switch (setting.kind) {
    case "toggle":
      return { ...base, kind: "toggle" }
    case "number":
      return { ...base, kind: "number", min: setting.min, max: setting.max }
    case "choice":
      return { ...base, kind: "select", options: setting.options }
    case "list":
      return { ...base, kind: "list", item: "text" }
    case "secret":
      return { ...base, kind: "secret" }
    case "text":
      return setting.long === true
        ? { ...base, kind: "multiline" }
        : { ...base, kind: "text", placeholder: setting.placeholder }
  }
}

/** The form a rule asks to fill in. */
export const descriptorsOfForm = (form: SettingsSpec) =>
  Object.entries(form).map(([name, setting]) => ofSetting(name, setting))
