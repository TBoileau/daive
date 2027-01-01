import type { NamedSchemas, SchemaFields, SchemaType } from "@daive/sdk/schema"

/** The module a view takes the type of its props from. */
export const PROPS_MODULE = "daive:template"

const OWN = ["Data", "Props"]
/** A schema as TypeScript may name it. */
const nameOf = (schema: string) => {
  const name = schema.replace(/\W/g, "_")
  return OWN.includes(name) ? `${name}_` : name
}

const typeOf = (type: SchemaType, named: NamedSchemas, indent: string): string => {
  switch (type.kind) {
    case "number":
    case "boolean":
      return type.kind
    case "json":
      return "unknown"
    case "choice":
      return type.options.map((option) => JSON.stringify(option)).join(" | ") || "never"
    case "list":
      return `ReadonlyArray<${typeOf(type.of, named, indent)}>`
    case "object":
      return bodyOf(type.fields, named, indent)
    case "ref":
      return Object.hasOwn(named, type.to) ? nameOf(type.to) : "unknown"
    default:
      return "string"
  }
}

const bodyOf = (fields: SchemaFields, named: NamedSchemas, indent = ""): string => {
  const inner = `${indent}  `
  const lines = fields.flatMap(({ name, label, help, required, type }) => {
    const said = [label, help].filter(Boolean).join(": ").replaceAll("*/", "* /")
    return [
      ...(said === "" ? [] : [`${inner}/** ${said} */`]),
      `${inner}readonly ${name}${required ? "" : "?"}: ${typeOf(type, named, inner)}`,
    ]
  })
  return lines.length === 0 ? "{}" : `{\n${lines.join("\n")}\n${indent}}`
}

/** What `daive:template` holds for a view whose data are `fields`. */
export const propsModule = (fields: SchemaFields, named: NamedSchemas) =>
  [
    ...Object.entries(named).map(
      ([name, held]) => `export interface ${nameOf(name)} ${bodyOf(held, named)}`,
    ),
    `/** What the view shows. */\nexport interface Data ${bodyOf(fields, named)}`,
    `export interface Props {
  /** \`null\` until something gives it. */
  readonly data: Data | null
  /** The script of the page is at work. */
  readonly running: boolean
  /** Starts the script of the page with these inputs: only when a person clicks or types. */
  readonly run: (inputs?: Readonly<Record<string, unknown>>) => void
}`,
  ].join("\n\n")
