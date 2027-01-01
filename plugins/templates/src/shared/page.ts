import { Text } from "@daive/sdk/i18n"
import { RunnableRef } from "@daive/sdk/work"
import { Schema } from "effect"

/** A template filled by what a script gives: `daive/pages/<id>.json`. */
export const Page = Schema.Struct({
  name: Schema.NonEmptyString,
  description: Schema.String,
  /** The name of a lucide icon. */
  icon: Schema.NullOr(Schema.String),
  template: Schema.String,
  script: RunnableRef,
  /** Who asks for the inputs of the script: the page draws their fields, or the view has a form. */
  form: Schema.Literals(["page", "view"]),
})
export type Page = typeof Page.Type

export const ListedPage = Schema.Struct({
  ...Page.fields,
  id: Schema.String,
  file: Schema.String,
  version: Schema.String,
})
export type ListedPage = typeof ListedPage.Type

/** What its script gave last, on this computer. */
export const Shown = Schema.Struct({
  /** `null` until it gave something. What is there stays when the next run fails. */
  given: Schema.NullOr(Schema.Struct({ at: Schema.Number, data: Schema.Json })),
  /** The last run. */
  href: Schema.NullOr(Schema.String),
  /** Why the last run gave nothing. */
  problem: Schema.NullOr(Text),
})
export type Shown = typeof Shown.Type
export const NOTHING: Shown = { given: null, href: null, problem: null }

/** The icon of one that has none. */
export const PAGE_ICON = "layout-dashboard"

export const PAGES = "/templates/pages"
export const pageHref = (id: string) => `${PAGES}/${encodeURIComponent(id)}`
/** The addresses next to those of the pages. */
export const TAKEN = ["new"]
