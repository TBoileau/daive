import { type Redacted, Schema } from "effect"
import { Text } from "../i18n/index.ts"

const words = {
  label: Text,
  help: Schema.optionalKey(Text),
  /** Those of one group are shown together, under its name. */
  group: Schema.optionalKey(Text),
  /** Shown where a connector is connected, not among its options: the app it signs in with. */
  connects: Schema.optionalKey(Schema.Boolean),
}

export const ToggleSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("toggle"),
  initial: Schema.Boolean,
})
export const NumberSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("number"),
  initial: Schema.Number,
  min: Schema.Number,
  max: Schema.Number,
  unit: Schema.optionalKey(Text),
})
export const TextSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("text"),
  initial: Schema.String,
  /** What it looks like, as a regular expression. */
  pattern: Schema.optionalKey(Schema.String),
  placeholder: Schema.optionalKey(Schema.String),
  /** Over several lines. Only where a template asks for it. */
  long: Schema.optionalKey(Schema.Boolean),
})
export const ChoiceSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("choice"),
  initial: Schema.String,
  options: Schema.Array(
    Schema.Struct({ value: Schema.String, label: Text, help: Schema.optionalKey(Text) }),
  ),
})
export const ListSetting = Schema.Struct({
  ...words,
  kind: Schema.Literal("list"),
  initial: Schema.Array(Schema.String),
  /** What each one looks like, as a regular expression. */
  pattern: Schema.optionalKey(Schema.String),
  placeholder: Schema.optionalKey(Schema.String),
})
/** Kept out of the project. The page knows whether it is set, never what it is. */
const SecretSetting = Schema.Struct({ ...words, kind: Schema.Literal("secret") })

/** A choice of the person, declared as data: its form is made from it. */
export const Setting = Schema.Union([
  ToggleSetting,
  NumberSetting,
  TextSetting,
  ChoiceSetting,
  ListSetting,
  SecretSetting,
])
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
      : S extends { readonly kind: "list" }
        ? ReadonlyArray<string>
        : S extends { readonly kind: "secret" }
          ? Redacted.Redacted<string> | null
          : string

export type ValuesOf<S extends SettingsSpec> = { readonly [K in keyof S]: ValueOf<S[K]> }

/** Those a config may fix: a secret has no place in a file of the project. */
export type FixableOf<S extends SettingsSpec> = {
  readonly [K in keyof S as S[K] extends { readonly kind: "secret" } ? never : K]?: ValueOf<S[K]>
}

/** What they all start at: nothing for a secret. */
export const initialOf = (setting: Setting): SettingValue | null =>
  setting.kind === "secret" ? null : setting.initial

/** Any value a setting can hold, as the page sends it. */
export const SettingValue = Schema.Union([
  Schema.Boolean,
  Schema.Number,
  Schema.String,
  Schema.Array(Schema.String),
])
export type SettingValue = typeof SettingValue.Type

/** Whether `setting` can hold `value`. Never a secret: it goes another way. */
export const accepts = (setting: Setting, value: unknown): value is SettingValue => {
  switch (setting.kind) {
    case "toggle":
      return typeof value === "boolean"
    case "number":
      return Number.isInteger(value) && Number(value) >= setting.min && Number(value) <= setting.max
    case "text":
      return typeof value === "string" && new RegExp(setting.pattern ?? "").test(value)
    case "choice":
      return setting.options.some((option) => option.value === value)
    case "list": {
      const pattern = new RegExp(setting.pattern ?? "")
      return (
        Array.isArray(value) && value.every((one) => typeof one === "string" && pattern.test(one))
      )
    }
    case "secret":
      return false
  }
}
