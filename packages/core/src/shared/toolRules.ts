import { Schema } from "effect"
import { Permission } from "./permission.ts"

/**
 * What I said of the tools of Claude Code, as it writes it: a tool, or some of its uses,
 * `Bash(git push:*)`. Never wins, then ask, then allow.
 */
export const ToolRules = Schema.Record(Permission, Schema.Array(Schema.String))
export type ToolRules = typeof ToolRules.Type

/** A rule is the name of a tool, maybe with what of it between parentheses. */
export const isRule = (text: string): boolean =>
  /^(mcp__[\w.*-]+|[A-Za-z_][\w.-]*(\(.*\))?)$/s.test(text.trim())

/** The tools every agent has: reading the project goes without saying. */
export const READING: ReadonlyArray<string> = ["Read", "Glob", "Grep"]
export const EDITING: ReadonlyArray<string> = ["Edit", "Write", "NotebookEdit"]

/** They change nothing but the run itself: asking about them would only slow it down. */
const HARMLESS: ReadonlyArray<string> = [
  "LSP",
  "ListAgents",
  "SubagentHandback",
  "TodoWrite",
  "TaskCreate",
  "TaskGet",
  "TaskList",
  "TaskUpdate",
  "TaskStop",
  "SetGoal",
  "EnterPlanMode",
  "ReportFindings",
  "CronList",
  "ReadNotifications",
  "ToolSearch",
  "WaitForMcpServers",
  "ListMcpResourcesTool",
  "EndConversation",
]

/** Claude Code asks about these by itself, and knows which of their uses are safe. */
const ASKED_BY_CLAUDE: ReadonlyArray<string> = [
  ...EDITING,
  "Bash",
  "PowerShell",
  "Monitor",
  "WebFetch",
  "WebSearch",
  "Skill",
  "Workflow",
  "ExitPlanMode",
  "Artifact",
]

/** What is done with a whole tool when I said nothing of it. */
export const toolDefault = (tool: string): Permission =>
  READING.includes(tool) || HARMLESS.includes(tool) ? "allow" : "ask"

export const toolPermission = (rules: ToolRules, tool: string): Permission =>
  (["deny", "ask", "allow"] as const).find((list) => rules[list].includes(tool)) ??
  toolDefault(tool)

/** The rules with what goes without saying, which Claude Code does not do by itself. */
export const withDefaults = (rules: ToolRules, tools: ReadonlyArray<string>): ToolRules => {
  const unsaid = tools.filter(
    (tool) =>
      !ASKED_BY_CLAUDE.includes(tool) &&
      !READING.includes(tool) &&
      !Object.values(rules).some((list) => list.includes(tool)),
  )
  const having = (permission: Permission) => [
    ...rules[permission],
    ...unsaid.filter((tool) => toolDefault(tool) === permission),
  ]
  return { allow: having("allow"), ask: having("ask"), deny: having("deny") }
}

/** The rules once each of `placed` is in `list` alone, or nowhere with `null`. */
export const placeRules = (
  rules: ToolRules,
  placed: ReadonlyArray<string>,
  list: Permission | null,
): ToolRules => {
  const without = (name: Permission) => rules[name].filter((rule) => !placed.includes(rule))
  const next = { allow: without("allow"), ask: without("ask"), deny: without("deny") }
  return list === null ? next : { ...next, [list]: [...next[list], ...new Set(placed)] }
}
