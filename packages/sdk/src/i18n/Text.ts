import type { Text as UiText, TextParam as UiTextParam } from "@daive/ui/i18n"
import { Schema } from "effect"

/**
 * The schemas of what `@daive/ui` renders: a `Text` crosses the wire, a file, a database. The
 * types are the UI kit's own, so the two can never say different things.
 */
export type TextParam = UiTextParam
export const TextParam: Schema.Codec<TextParam> = Schema.Union([
  Schema.String,
  Schema.Number,
  Schema.suspend((): Schema.Codec<Text> => Text),
])

export const TextKey = Schema.Struct({
  key: Schema.String,
  params: Schema.optionalKey(Schema.Record(Schema.String, TextParam)),
})
export type TextKey = typeof TextKey.Type

export const TextLiteral = Schema.Struct({ literal: Schema.String })
export type TextLiteral = typeof TextLiteral.Type

/** A sentence for a person: a catalog's key with its parameters, or words shown as they are. */
export type Text = UiText
export const Text: Schema.Codec<Text> = Schema.Union([TextKey, TextLiteral])
