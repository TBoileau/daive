import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure, personal, reads, TemplateValues, writes } from "@daive/sdk/plugin"
import { Reference, StoreItem, WORK, Workspace, WorkspaceRule, workRpcs } from "@daive/sdk/work"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Home, HomePlace } from "./home.ts"
import { WorkMessages } from "./workMessages.ts"

const words = WorkMessages.text
const byId = { id: Schema.String }

/** A copy of a repository, on a branch of its own. */
export const Worktree = Schema.Struct({
  path: Schema.String,
  branch: Schema.NullOr(Schema.String),
  /** How many of its files are not committed. */
  changed: Schema.Number,
})
export type Worktree = typeof Worktree.Type

export const workspaceHref = (id: string) => `/workspaces/${encodeURIComponent(id)}`

/** What a text points at, as it is shown there. */
export const Cited = Schema.Struct({
  ...Reference.fields,
  /** "Agent" */
  kind: Text,
  /** `false` once it was deleted, or its plugin is off. */
  available: Schema.Boolean,
})
export type Cited = typeof Cited.Type

/** Workspaces, views and launches: part of the core, built as any plugin. */
export const work = definePlugin(WORK, {
  name: words("work"),
  description: words("description"),
  settings: {
    worktrees: {
      kind: "text",
      label: words("worktrees"),
      help: words("worktreesHint"),
      initial: ".claude/worktrees",
      pattern: "^\\S.*$",
    },
    branches: {
      kind: "text",
      label: words("branches"),
      help: words("branchesHint"),
      initial: "daive/",
      pattern: "^([A-Za-z0-9][\\w.-]*/)*([A-Za-z0-9][\\w.-]*)?$",
    },
  },
  templates: {
    worktrees: {
      ...{ name: words("worktreesOf"), description: words("worktreesOfHint"), icon: "git-branch" },
      when: "To show the worktrees of a workspace, and what each has to commit.",
      inputs: {
        workspace: { kind: "reference", of: "workspace", label: words("workspace") },
      },
      ...{ least: { w: 4, h: 2 }, size: { w: 6, h: 4 } },
    },
  },
  rpcs: workRpcs.merge(
    RpcGroup.make(
      Rpc.make("AddWorkspace", {
        payload: { path: Schema.NonEmptyString },
        success: Schema.String,
        error: Failure,
      }).pipe(writes("Adds a folder of this computer as a workspace. Gives its id.")),
      Rpc.make("ChangeWorkspace", {
        payload: {
          ...byId,
          was: Workspace.fields.version,
          name: Workspace.fields.name,
          rules: Schema.Array(WorkspaceRule),
        },
        error: Failure,
      }).pipe(writes("Replaces the name and all the rules of a workspace.")),
      /** Claude Code then runs the hooks of its folder: a person says so. */
      Rpc.make("TrustWorkspace", {
        payload: { ...byId, trusted: Schema.Boolean },
        error: Failure,
      }).pipe(personal()),
      Rpc.make("RemoveWorkspace", { payload: byId, error: Failure }).pipe(
        writes("Forgets a workspace. Its folder stays."),
      ),
      Rpc.make("ListWorktrees", {
        payload: byId,
        success: Schema.Array(Worktree),
        error: Failure,
      }).pipe(reads("The worktrees of a workspace, and how many files each has to commit.")),
      Rpc.make("RemoveWorktree", {
        payload: {
          ...byId,
          path: Schema.String,
          /** Even when something in it is not committed. */
          force: Schema.Boolean,
        },
        error: Failure,
      }).pipe(writes()),
      /** The folders in one of this computer, for who picks a workspace. */
      Rpc.make("ListFolders", {
        payload: { path: Schema.String },
        success: Schema.Struct({
          path: Schema.String,
          folders: Schema.Array(Schema.Struct({ name: Schema.String, repository: Schema.Boolean })),
        }),
        error: Failure,
      }).pipe(personal()),
      /** Without those that never were. */
      Rpc.make("ResolveReferences", {
        payload: {
          references: Schema.Array(Schema.Struct({ prefix: Schema.String, id: Schema.String })),
        },
        success: Schema.Array(Cited),
      }).pipe(personal()),
      Rpc.make("ReadItem", {
        payload: { store: Schema.String, id: Schema.String },
        success: Schema.Struct({ item: StoreItem, text: Schema.String }),
        error: Failure,
      }).pipe(reads("All there is to know of an item of a store.")),
      Rpc.make("ReplaceTemplate", {
        payload: { template: Schema.String, by: Schema.String },
        error: Failure,
      }).pipe(
        writes(
          "Shows the template `by` wherever the other was placed: pages, home page, sessions. The same id twice brings the first one back.",
        ),
      ),
      Rpc.make("ReadHome", { success: Home }).pipe(
        reads("The home page of the person: the templates on it, in a grid of 12 columns."),
      ),
      Rpc.make("ChangeOnHome", {
        payload: { ...byId, inputs: TemplateValues },
        error: Failure,
      }).pipe(writes("Replaces all the inputs of a template of the home page.")),
      Rpc.make("ArrangeHome", {
        payload: { places: Schema.Array(HomePlace) },
        error: Failure,
      }).pipe(writes("Moves and resizes templates of the home page. The others make room.")),
      Rpc.make("TakeOffHome", { payload: byId, error: Failure }).pipe(
        writes("Takes a template off the home page."),
      ),
      Rpc.make("PutBackOnHome", { payload: byId, error: Failure }).pipe(
        writes("Puts back a template that was taken off the home page."),
      ),
      Rpc.make("ResetHome", { error: Failure }).pipe(
        writes("Makes the home page again as Daive has it at first: what was composed is lost."),
      ),
    ),
  ),
})
