import { Schema } from "effect"
import { Text } from "../i18n/index.ts"
import { SettingsSpec, SettingValue } from "../plugin/settings.ts"
import { Conditions } from "./condition.ts"
import type { StoreInfo, StoreItem } from "./store.ts"

/**
 * Which items belong to a workspace. `filter`: conditions on the fields of any store. `kind`: a
 * rule a plugin brings, filled in by `values`.
 */
export const WorkspaceRule = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("filter"),
    store: Schema.String,
    conditions: Conditions,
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
  /** Where it was cloned from, as git says. */
  remote: Schema.NullOr(Schema.String),
  defaultBranch: Schema.NullOr(Schema.String),
  /** Its folder is there. */
  available: Schema.Boolean,
  /** In their order: the first workspace with one that matches is the one. */
  rules: Schema.Array(WorkspaceRule),
})
export type Workspace = typeof Workspace.Type

/** A kind of rule a plugin brings, as its form is drawn. */
export const RuleKindInfo = Schema.Struct({
  id: Schema.String,
  store: Schema.String,
  /** "Is in the repository of the workspace". */
  name: Text,
  help: Schema.optionalKey(Text),
  form: SettingsSpec,
})
export type RuleKindInfo = typeof RuleKindInfo.Type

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
      one === null || one === undefined || one === "" ? [] : [String(one)],
    )
    if (values.length > 0) {
      return { type: "filter", store: store.id, conditions: [{ field, operator: "is", values }] }
    }
  }
  return null
}

const SCP = /^(?:[^@/\s]+@)?([^:/\s]+):(?!\/\/)(.+)$/
const ADDRESS = /^(?:https?|ssh|git|git\+ssh):\/\/(?:[^@/\s]+@)?([^/:\s]+)(?::\d+)?\/(.+)$/
/** The host a service also answers SSH on, over 443: `ssh.github.com`. */
const SSH_HOST = /^(?:alt)?ssh\./

const repositoryOf = (remote: string): { readonly host: string; readonly path: string } => {
  const text = remote.trim()
  const [, host = "", rest = text.replace(/^file:\/\//, "")] =
    ADDRESS.exec(text) ?? (text.includes("://") ? null : SCP.exec(text)) ?? []
  return {
    host: host.toLowerCase().replace(SSH_HOST, ""),
    path: rest
      .replace(/[?#].*$/, "")
      .replace(/^\/+|\/+$/g, "")
      .replace(/\.git$/, "")
      .toLowerCase(),
  }
}

/** Whether two addresses are of one repository, by HTTPS or by SSH. */
export const isSameRepository = (a: string, b: string): boolean => {
  const [one, other] = [repositoryOf(a), repositoryOf(b)]
  if (one.path === "" || other.path === "") return false
  if (one.host !== "" && other.host !== "") {
    return one.host === other.host && one.path === other.path
  }
  // One on a disk names no host, and its path starts before the repository's.
  return (
    one.path === other.path ||
    `/${one.path}`.endsWith(`/${other.path}`) ||
    `/${other.path}`.endsWith(`/${one.path}`)
  )
}
