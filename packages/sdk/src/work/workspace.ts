import { conditionIsWhole } from "@daive/ui/model"
import { Schema } from "effect"
import { Text } from "../i18n/index.ts"
import { accepts, initialOf, SettingsSpec, SettingValue } from "../plugin/settings.ts"
import { Conditions, ME } from "./condition.ts"
import type { StoreInfo, StoreItem } from "./store.ts"

/**
 * Which items belong to a workspace. `filter`: conditions on the fields of any store. `kind`: a
 * rule a plugin brings, filled in by `values`.
 */
export const WorkspaceRule = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("filter"),
    store: Schema.String,
    // One that asks nothing would take every item.
    conditions: Conditions.check(
      Schema.makeFilter((all) => all.length > 0 && all.every(conditionIsWhole), {
        expected: "at least one condition, and each with a value",
      }),
    ),
  }),
  Schema.Struct({
    type: Schema.Literal("kind"),
    store: Schema.String,
    /** The id of its `RuleKind`. */
    kind: Schema.String,
    values: Schema.Record(Schema.String, SettingValue),
  }),
])
export type WorkspaceRule = typeof WorkspaceRule.Type

/** A folder I work in. What runs, runs in one. */
export const Workspace = Schema.Struct({
  /** From the name of its folder, and never changed: `api`. */
  id: Schema.String,
  name: Schema.String,
  path: Schema.String,
  /** A `folder` has no branches: nothing runs apart from what is in it. */
  kind: Schema.Literals(["repository", "folder"]),
  /** Where it was cloned from, without what git signs in with: see `withoutCredentials`. */
  remote: Schema.NullOr(Schema.String),
  defaultBranch: Schema.NullOr(Schema.String),
  /** Its folder is there. */
  available: Schema.Boolean,
  /** In their order: the first workspace with one that matches is the one. */
  rules: Schema.Array(WorkspaceRule),
  /** I let Claude Code follow what its folder sets up, whose hooks run commands. */
  trusted: Schema.Boolean,
  /** A mark of its name and its rules, to give back with a change of them. */
  version: Schema.String,
})
export type Workspace = typeof Workspace.Type

/** A kind of rule a plugin brings, as its form is drawn. */
export const RuleKindInfo = Schema.Struct({
  id: Schema.String,
  store: Schema.String,
  /** "Is in the repository of the workspace". */
  name: Text,
  help: Schema.optionalKey(Text),
  /** Never a secret: a rule is kept as it is, and shown. */
  form: SettingsSpec,
})
export type RuleKindInfo = typeof RuleKindInfo.Type

/** Nothing is missing in it: it can be kept. `kind`: the one it names, when it is there. */
export const ruleIsWhole = (rule: WorkspaceRule, kind?: RuleKindInfo): boolean =>
  rule.type === "filter"
    ? rule.conditions.length > 0 && rule.conditions.every(conditionIsWhole)
    : kind === undefined ||
      Object.entries(kind.form).every(([name, setting]) =>
        accepts(setting, rule.values[name] ?? initialOf(setting)),
      )

/**
 * The rule that would find the workspace of `item` the next time, from the first field that says
 * where it belongs; `null` when the item says nothing of it.
 */
export const suggestedFilter = (
  store: Pick<StoreInfo, "id" | "belongs">,
  item: Pick<StoreItem, "values">,
): WorkspaceRule | null => {
  for (const field of store.belongs) {
    const held = item.values[field]
    const values = (Array.isArray(held) ? held : [held]).flatMap((one) =>
      one === null || one === undefined || one === "" || one === ME ? [] : [String(one)],
    )
    if (values.length > 0) {
      // All of them: any one would take items of other workspaces.
      const conditions = values.map((value) => ({
        field,
        operator: "is" as const,
        values: [value],
      }))
      return { type: "filter", store: store.id, conditions }
    }
  }
  return null
}

const SCP = /^(?:[^/\s]*@)?([^@:/\s]+):(?!\/\/)(.+)$/
const ADDRESS = /^(?:https?|ssh|git|git\+ssh):\/\/(?:[^/\s]*@)?([^@/:\s]+)(?::\d+)?\/(.+)$/
/** The host a service also answers SSH on: `ssh.github.com`, `ssh.dev.azure.com`. */
const SSH_HOST = /^(?:alt)?ssh\./

const repositoryOf = (remote: string): { readonly host: string | null; readonly path: string } => {
  const text = remote.trim()
  const [, host = null, rest = text.replace(/^file:\/\//, "")] =
    ADDRESS.exec(text) ?? (text.includes("://") ? null : SCP.exec(text)) ?? []
  return {
    host: host?.toLowerCase().replace(SSH_HOST, "") ?? null,
    path: rest
      .replace(/[?#].*$/, "")
      .replace(/^\/+|\/+$/g, "")
      .replace(/\.git$/, "")
      // Azure DevOps writes the same repository in two ways.
      .replace(/^v3\/([^/]+\/[^/]+\/[^/]+)$/, "$1")
      .replace(/^([^/]+)\/_git\/([^/]+)$/, "$1/$2/$2")
      .replace("/_git/", "/")
      .toLowerCase(),
  }
}

/** An SSH config names a host as it likes: `github-work`, `github.com-work`. */
const isAlias = (host: string, of: string) =>
  host === of || !host.includes(".") || host.startsWith(`${of}-`)

/** Whether two addresses are of one repository, by HTTPS or by SSH. */
export const isSameRepository = (a: string, b: string): boolean => {
  const [one, other] = [repositoryOf(a), repositoryOf(b)]
  if (one.path === "" || other.path === "") return false
  if (one.host !== null && other.host !== null) {
    return (
      one.path === other.path && (isAlias(one.host, other.host) || isAlias(other.host, one.host))
    )
  }
  if (one.path === other.path) return true
  // One on a disk names no host, and its path starts before the repository's.
  const [short, long] = [one.path, other.path].toSorted((x, y) => x.length - y.length)
  return short?.includes("/") === true && `/${long}`.endsWith(`/${short}`)
}

/** An address as it can be shown: a token is often left in the one a repository is cloned from. */
export const withoutCredentials = (remote: string): string =>
  remote.replace(/^(https?:\/\/)[^/\s]*@/, "$1")
