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

const SCRIPT_PROPS = `export interface Props {
  /** \`null\` until something gives it. */
  readonly data: Data | null
  /** The script of the page is at work. */
  readonly running: boolean
  /** Starts the script of the page with these inputs: only when a person clicks or types. */
  readonly run: (inputs?: Readonly<Record<string, unknown>>) => void
}`

/** What each action takes, by its id; `null` for one whose input cannot be told. */
export type ActionInputs = Readonly<Record<string, SchemaFields | null>>

const storeProps = (actions: ActionInputs, named: NamedSchemas) => `/** What each action takes. */
export interface Actions {
${Object.entries(actions)
  .map(([id, input]) => {
    const body = input === null ? "Readonly<Record<string, unknown>>" : bodyOf(input, named, "  ")
    return `  readonly ${JSON.stringify(id)}: ${body}`
  })
  .join("\n")}
}
export interface Props {
  readonly data: Data
  /** An action is asked, or being done. */
  readonly running: boolean
  /** How many were done since it is shown: a form with it for key starts again. */
  readonly done: number
  /** Has Daive do an action, once the person who clicked says yes: only when they click. */
  readonly act: <Id extends keyof Actions>(action: Id, input: Actions[Id]) => void
}`

/**
 * What `daive:template` holds for a view whose data are `fields`. One that the stores fill has
 * `actions`, be it none.
 */
export const propsModule = (
  fields: SchemaFields,
  named: NamedSchemas,
  actions: ActionInputs | null = null,
) =>
  [
    ...Object.entries(named).map(
      ([name, held]) => `export interface ${nameOf(name)} ${bodyOf(held, named)}`,
    ),
    `/** What the view shows. */\nexport interface Data ${bodyOf(fields, named)}`,
    actions === null ? SCRIPT_PROPS : storeProps(actions, named),
  ].join("\n\n")
