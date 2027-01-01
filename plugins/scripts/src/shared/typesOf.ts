import type { SchemaFields } from "@daive/sdk/schema"
import { jsonSchemaOf } from "@daive/sdk/schema"

type Json = Readonly<Record<string, unknown>>
const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const listOf = (value: unknown): ReadonlyArray<unknown> => (Array.isArray(value) ? value : [])

/** A comment that ends where it should, whatever it says. */
const told = (words: unknown) =>
  typeof words === "string" && words !== "" ? `/** ${words.replaceAll("*/", "*\\/")} */ ` : ""

/** The TypeScript type of what a JSON Schema describes; `unknown` for what it has no word for. */
export const typeOf = (schema: unknown, defs: Json = {}, depth = 0): string => {
  if (!isRecord(schema) || depth > 12) return "unknown"
  const within = isRecord(schema.$defs) ? { ...defs, ...schema.$defs } : defs
  const of = (one: unknown) => typeOf(one, within, depth + 1)
  if (typeof schema.$ref === "string") {
    return of(
      within[schema.$ref.split("/").at(-1)?.replaceAll("~1", "/").replaceAll("~0", "~") ?? ""],
    )
  }
  if ("const" in schema) return JSON.stringify(schema.const)
  if (Array.isArray(schema.enum)) {
    return schema.enum.map((one) => JSON.stringify(one)).join(" | ") || "never"
  }
  const either = listOf(schema.anyOf ?? schema.oneOf)
  if (either.length > 0) return [...new Set(either.map(of))].join(" | ")
  if (Array.isArray(schema.type)) {
    return schema.type.map((type: unknown) => of({ ...schema, type })).join(" | ")
  }
  switch (schema.type) {
    case "string":
    case "boolean":
    case "null":
      return schema.type
    case "number":
    case "integer":
      return "number"
    case "array":
      return `ReadonlyArray<${of(schema.items)}>`
    case "object": {
      const required = listOf(schema.required)
      const fields = Object.entries(isRecord(schema.properties) ? schema.properties : {}).map(
        ([name, one]) =>
          `${told(isRecord(one) ? (one.description ?? one.title) : "")}readonly ${JSON.stringify(name)}${required.includes(name) ? "" : "?"}: ${of(one)}`,
      )
      return fields.length === 0 ? "Readonly<Record<string, unknown>>" : `{ ${fields.join("; ")} }`
    }
    default:
      return "unknown"
  }
}

/** What an action is, for the types of who does it. */
interface Doable {
  readonly id: string
  readonly help: string
  readonly input: unknown
}

/** What the editor knows of one script: `inputs`, what it gives back, and what `act` may do. */
export const declarationsOf = (
  {
    inputs,
    outputs,
    actions,
  }: {
    readonly inputs: SchemaFields
    readonly outputs: SchemaFields
    readonly actions: ReadonlyArray<string>
  },
  named: Readonly<Record<string, SchemaFields>>,
  known: ReadonlyArray<Doable>,
) => {
  const fields = (given: SchemaFields) => typeOf(jsonSchemaOf(given, named))
  const acts = actions.map((id) => {
    const action = known.find((one) => one.id === id)
    const input = isRecord(action?.input) ? action.input : {}
    const optional = listOf(input.required).length === 0 ? "?" : ""
    return `    ${told(action?.help)}(action: ${JSON.stringify(id)}, input${optional}: ${typeOf(input)}): Promise<unknown>`
  })
  return `import "@daive/sdk/script"
declare module "@daive/sdk/script" {
  interface ThisScript {
    inputs: ${fields(inputs)}
    outputs: ${outputs.length === 0 ? "unknown" : fields(outputs)}
    act: ${acts.length === 0 ? "(action: never, input?: never) => Promise<unknown>" : `{\n${acts.join("\n")}\n  }`}
  }
}
`
}

/** What Node gives every script, in short: the types of Node are megabytes. */
export const NODE_TYPES = `declare module "*"
declare const console: { readonly [name in "log" | "info" | "warn" | "error" | "debug"]: (...words: ReadonlyArray<unknown>) => void }
declare const process: { readonly env: Readonly<Record<string, string | undefined>>; readonly cwd: () => string; readonly platform: string }
declare function setTimeout(run: () => void, ms?: number): number
declare function clearTimeout(timer: number): void
declare function structuredClone<T>(value: T): T
declare const Buffer: any
declare const crypto: any
declare const AbortController: any
declare const AbortSignal: any
declare const TextEncoder: any
declare const TextDecoder: any
declare const URL: any
declare const URLSearchParams: any
declare function fetch(address: string, options?: object): Promise<{
  readonly ok: boolean
  readonly status: number
  readonly headers: { readonly get: (name: string) => string | null }
  readonly json: () => Promise<any>
  readonly text: () => Promise<string>
}>
`
