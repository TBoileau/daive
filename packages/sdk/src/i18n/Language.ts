import { LANGUAGES, type Language as UiLanguage } from "@daive/ui/i18n"
import { Schema } from "effect"

/** The languages of the interface, as `@daive/ui` lists them. */
export type Language = UiLanguage
export const Language = Schema.Literals(LANGUAGES)
