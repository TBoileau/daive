import { Failure } from "@daive/sdk/plugin"
import type { Automation, AutomationKind } from "../../shared/automations.ts"

/** What the top of a file says of it: its description, and a value for each name. */
interface Head {
  readonly description: string
  readonly fields: ReadonlyMap<string, string>
  /** What it runs: the instructions of an agent, the code of a script. */
  readonly source: string
}

/** The lines between `---` at the top of an agent: `on: issues.created`. */
const headOfAgent = (content: string): Head => {
  const [, head = "", body = content] =
    /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(content) ?? []
  const fields = new Map<string, string>()
  for (const line of head.split(/\r?\n/)) {
    const [, name, value = ""] = /^([a-z]+):\s*(.*)$/.exec(line) ?? []
    if (name !== undefined) fields.set(name, value.replace(/^(["'])(.*)\1$/, "$2"))
  }
  return { description: fields.get("description") ?? "", fields, source: body.trim() }
}

/** The comment at the top of a script, read without running it: `@on issues.created`. */
const headOfScript = (content: string): Head => {
  const [, comment = ""] = /^(?:#!.*\n)?\s*\/\*\*([\s\S]*?)\*\//.exec(content) ?? []
  const lines = comment.split("\n").map((line) => line.replace(/^\s*\*?\s?/, "").trimEnd())
  const fields = new Map<string, string>()
  const description: Array<string> = []
  for (const line of lines) {
    const [, name, value = ""] = /^@([a-z]+)\s*(.*)$/.exec(line) ?? []
    if (name !== undefined) fields.set(name, value)
    else if (fields.size === 0) description.push(line)
  }
  return { description: description.join(" ").trim(), fields, source: content }
}

/** `issues.read, issues.comment`, `[issues.read]` or `issues.read issues.comment`. */
const listOf = (value = "") => value.split(/[\s,[\]]+/).filter((one) => one !== "")

const KNOWN = {
  agent: ["description", "on", "actions", "tools", "model"],
  script: ["on", "actions"],
} as const satisfies Record<AutomationKind, ReadonlyArray<string>>

/** What a file declares. A word it does not know is refused: a typo would be a wrong permission. */
export const parseAutomation = (
  kind: AutomationKind,
  name: string,
  file: string,
  content: string,
): Omit<Automation, "digest" | "neverAlone"> | Failure => {
  const head = kind === "agent" ? headOfAgent(content) : headOfScript(content)
  const known: ReadonlyArray<string> = KNOWN[kind]
  const unknown = [...head.fields.keys()].find((field) => !known.includes(field))
  if (unknown !== undefined) {
    return Failure.of(`It says "${unknown}", and may say: ${known.join(", ")}.`)
  }
  if (head.source === "") return Failure.of("It has no instructions.")
  return {
    id: `${kind}:${name}`,
    kind,
    name,
    file,
    description: head.description,
    on: head.fields.get("on") || null,
    actions: listOf(head.fields.get("actions")),
    tools: listOf(head.fields.get("tools")),
    model: head.fields.get("model") || null,
    source: head.source,
  }
}

/** All a script imports by name: `./labels.ts`, `effect`, `node:fs`. */
export const importsIn = (content: string): ReadonlyArray<string> =>
  [...content.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g)].flatMap(([, name]) =>
    name === undefined ? [] : [name],
  )

/** Whether it may import what its text does not name: `require`, or an `import()` of a variable. */
export const importsUnseen = (content: string) =>
  /\brequire\s*\(|\bcreateRequire\b|\bimport\s*\(\s*(?!["'][^"']+["']\s*[,)])/.test(content)
