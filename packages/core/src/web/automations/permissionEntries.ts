import type { Text } from "@daive/sdk/i18n"
import { hasWords } from "@daive/sdk/web"
import type { OfferedAction } from "../../shared/automations.ts"
import type { Permission } from "../../shared/permission.ts"
import { type ToolRules, toolDefault, toolPermission } from "../../shared/toolRules.ts"
import { TOOL_GROUPS, TOOL_NAMES, TOOLS, type ToolGroup, ToolMessages } from "../../shared/tools.ts"

/** Something agents may do: an action of a plugin, or a tool of Claude Code. */
export interface PermissionEntry {
  readonly id: string
  readonly title: Text
  readonly permission: Permission
  readonly writes: boolean
}

export interface PermissionGroup {
  readonly kind: "actions" | "tools"
  /** The plugin, or what the tools are for. */
  readonly key: string
  readonly entries: ReadonlyArray<PermissionEntry>
}

/** `issues.comment` is of `issues`. */
const pluginOf = ({ id }: OfferedAction) => id.slice(0, id.indexOf("."))

/** All that can be permitted: what the plugins offer, then the tools. */
export const groupsOf = (
  actions: ReadonlyArray<OfferedAction>,
  rules: ToolRules,
): ReadonlyArray<PermissionGroup> => [
  ...[...new Set(actions.map(pluginOf))].map(
    (key): PermissionGroup => ({
      kind: "actions",
      key,
      entries: actions
        .filter((action) => pluginOf(action) === key)
        .map(({ id, title, permission, effect }) => ({
          ...{ id, title, permission },
          writes: effect === "write",
        })),
    }),
  ),
  ...TOOL_GROUPS.map(
    (key: ToolGroup): PermissionGroup => ({
      kind: "tools",
      key,
      entries: TOOLS[key].map((tool) => ({
        id: tool,
        title: ToolMessages.text(tool),
        permission: toolPermission(rules, tool),
        writes: false,
      })),
    }),
  ),
]

/** The groups with what has the words and that permission alone, without those left empty. */
export const filtered = (
  groups: ReadonlyArray<PermissionGroup>,
  search: string,
  permission: Permission | "all",
  text: (words: Text) => string,
): ReadonlyArray<PermissionGroup> =>
  groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter(
        (entry) =>
          (permission === "all" || entry.permission === permission) &&
          hasWords([entry.id, text(entry.title)], search),
      ),
    }))
    .filter(({ entries }) => entries.length > 0)

/** What they all have, or `null` when they differ. */
export const commonOf = (entries: ReadonlyArray<PermissionEntry>): Permission | null => {
  const [first] = entries
  return first !== undefined && entries.every((one) => one.permission === first.permission)
    ? first.permission
    : null
}

/**
 * The list each tool goes to for `permission`: none for what it has anyway, so that the auto mode
 * still judges what I said nothing of.
 */
export const placesOf = (tools: ReadonlyArray<string>, permission: Permission) => {
  const own = tools.filter((tool) => toolDefault(tool) === permission)
  const said = tools.filter((tool) => !own.includes(tool))
  return [
    { rules: own, list: null },
    { rules: said, list: permission },
  ].filter(({ rules }) => rules.length > 0)
}

const WHOLE = new Set<string>(TOOL_NAMES)

/** The rules about a part of a tool, or about one that is not listed. */
export const preciseOf = (rules: ToolRules): ToolRules => {
  const precise = (list: Permission) => rules[list].filter((rule) => !WHOLE.has(rule))
  return { allow: precise("allow"), ask: precise("ask"), deny: precise("deny") }
}
