import { Schema } from "effect"
import { Text } from "../i18n/index.ts"

const words = { label: Text, help: Schema.optionalKey(Text) }

const ToggleSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("toggle"),
  initial: Schema.Boolean,
})
const NumberSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("number"),
  initial: Schema.Number,
  min: Schema.Number,
  max: Schema.Number,
  unit: Schema.optionalKey(Text),
})
const TextSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("text"),
  initial: Schema.String,
})
const ChoiceSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("choice"),
  initial: Schema.String,
  options: Schema.Array(Schema.Struct({ value: Schema.String, label: Text })),
})

/** A choice of the person, declared as data: its form is made from it. */
export const Setting = Schema.Union([ToggleSetting, NumberSetting, TextSetting, ChoiceSetting])
export type Setting = typeof Setting.Type

/** The settings of a plugin, by name. */
export const SettingsSpec = Schema.Record(Schema.String, Setting)
export type SettingsSpec = typeof SettingsSpec.Type

/** What a setting holds. */
export type ValueOf<S extends Setting> = S extends { readonly kind: "choice" }
  ? S["options"][number]["value"]
  : S extends { readonly kind: "toggle" }
    ? boolean
    : S extends { readonly kind: "number" }
      ? number
      : string

export type ValuesOf<S extends SettingsSpec> = { readonly [K in keyof S]: ValueOf<S[K]> }

/** Any value a setting can hold, as the page sends it. */
export const SettingValue = Schema.Union([Schema.Boolean, Schema.Number, Schema.String])
export type SettingValue = typeof SettingValue.Type

/** Whether `setting` can hold `value`. */
export const accepts = (setting: Setting, value: unknown): value is SettingValue => {
  switch (setting.kind) {
    case "toggle":
      return typeof value === "boolean"
    case "number":
      return typeof value === "number" && value >= setting.min && value <= setting.max
    case "text":
      return typeof value === "string"
    case "choice":
      return setting.options.some((option) => option.value === value)
  }
}
