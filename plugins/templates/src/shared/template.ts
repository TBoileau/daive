import { SchemaFields } from "@daive/sdk/schema"
import { Schema } from "effect"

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
  Record<TemplateKind, Pick<Template, "fields" | "example" | "source">>
> = {
  view: {
    fields: [{ name: "title", required: true, type: { kind: "text" } }],
    example: { title: "Hello" },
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
    source: "# {{ title }}\n",
  },
}
