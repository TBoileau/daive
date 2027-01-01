import { Text } from "@daive/sdk/i18n"
import { TemplateValues } from "@daive/sdk/plugin"
import { HomeCell } from "@daive/sdk/work"
import { Schema } from "effect"

export const HomePlace = Schema.Struct({ id: Schema.String, ...HomeCell.fields })
export type HomePlace = typeof HomePlace.Type

/** A template on the home page. */
export const HomeTemplate = Schema.Struct({
  /** Its own: one template may be there twice. */
  ...HomePlace.fields,
  template: Schema.String,
  /** As it was called when it was placed: it is still named once it is gone. */
  name: Text,
  inputs: TemplateValues,
})
export type HomeTemplate = typeof HomeTemplate.Type

export const Home = Schema.Struct({
  templates: Schema.Array(HomeTemplate),
  /** I changed it: the one Daive makes is another. */
  mine: Schema.Boolean,
})

/** What the home page says it changed under: it does at each move of one. */
export const HOME = "work.home"
