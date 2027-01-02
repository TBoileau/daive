import { literal } from "@daive/sdk/i18n"
import { type TemplateInfo, templateInfo } from "@daive/sdk/plugin"
import { SchemaFields } from "@daive/sdk/schema"
import { Schema } from "effect"
import { Catalog, catalogId, inputsOf } from "./catalog.ts"
import { TemplatesMessages } from "./messages.ts"

/** `view`: a component of React, in a `.tsx`. `text`: Markdown with the data in it, in a `.md`. */
export const TemplateKind = Schema.Literals(["view", "text"])
export type TemplateKind = typeof TemplateKind.Type

/** What is shown, once it has data: `daive/templates/<id>.tsx` or `.md`. */
export const Template = Schema.Struct({
  name: Schema.NonEmptyString,
  description: Schema.String,
  /** The name of a lucide icon; that of its kind without it. */
  icon: Schema.NullOr(Schema.String),
  kind: TemplateKind,
  /** What its data are. */
  fields: SchemaFields,
  /** Data to look at it with. */
  example: Schema.Record(Schema.String, Schema.Json),
  /**
   * What makes it one of the catalog, filled by the stores of Daive: `fields` and `example` say
   * nothing then. `null` for one that a script fills, on a page.
   */
  catalog: Schema.NullOr(Catalog),
  source: Schema.String,
})
export type Template = typeof Template.Type

export const ListedTemplate = Schema.Struct({
  ...Template.fields,
  /** The name of its file, which pages point at: it stays when the template is renamed. */
  id: Schema.String,
  file: Schema.String,
  version: Schema.String,
})
export type ListedTemplate = typeof ListedTemplate.Type

/** What draws those of the catalog, in the page of this plugin. */
export const MINE = "mine"

/** The addresses next to those of the templates. */
export const TAKEN = ["pages", "new"]

export const templateHref = (id: string) => `/templates/${encodeURIComponent(id)}`

/** The icon of one that has none. */
export const KIND_ICONS: Readonly<Record<TemplateKind, string>> = {
  view: "code-xml",
  text: "file-text",
}

/** What a new one starts with. */
export const STARTERS: Readonly<
  Record<TemplateKind, Pick<Template, "fields" | "example" | "catalog" | "source">>
> = {
  view: {
    fields: [{ name: "title", required: true, type: { kind: "text" } }],
    example: { title: "Hello" },
    catalog: null,
    source: `import type { Props } from "daive:template"

/** \`data\` is null until something gives it. */
export default function View({ data }: Props) {
  if (data === null) return <p>Nothing to show yet.</p>
  return <h1>{data.title}</h1>
}
`,
  },
  text: {
    fields: [{ name: "title", required: true, type: { kind: "text" } }],
    example: { title: "Hello" },
    catalog: null,
    source: "# {{ title }}\n",
  },
}

/** A template the stores fill, as the catalog lists those of the plugins. */
export const infoOf = (
  id: string,
  { name, description, icon, kind }: Pick<Template, "name" | "description" | "icon" | "kind">,
  catalog: Catalog,
): TemplateInfo => {
  const { when, places, insteadOf, size } = catalog
  return templateInfo(
    {
      ...{ name: literal(name), description: literal(description) },
      ...{ icon: icon ?? KIND_ICONS[kind], when, inputs: inputsOf(catalog) },
      ...(places === undefined ? {} : { places }),
      ...(insteadOf === undefined ? {} : { insteadOf }),
      ...(size === undefined ? {} : { size }),
    },
    {
      id: catalogId(id),
      from: TemplatesMessages.text("mine"),
      draws: { plugin: "templates", name: MINE },
    },
  )
}
