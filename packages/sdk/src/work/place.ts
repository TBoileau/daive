import { Schema } from "effect"

/**
 * Where a run works. Said by what starts it, never by what is started: the same agent works in
 * the folder when I ask, and apart when a hook does.
 * - `folder`: the folder of the workspace, as it is
 * - `isolated`: a worktree of its own, on a new branch
 * - `branch`: a worktree on the branch of the item, a pull request for instance
 * - `none`: in no workspace; it has an empty folder
 */
export const RunPlace = Schema.Literals(["folder", "isolated", "branch", "none"])
export type RunPlace = typeof RunPlace.Type

/** What an item says of a repository, for a run that works on its branch. */
export interface ItemCheckout {
  /** Where it is cloned from: `https://github.com/acme/api`. */
  readonly remote: string | null
  readonly branch: string | null
}

/** The place nearest to the one wanted, among those a workspace has. */
export const placeIn = (
  wanted: RunPlace,
  workspace: { readonly kind: "repository" | "folder" } | null,
  branch: string | null,
): RunPlace => {
  // Never the folder I work in for what asked to be out of it.
  if (workspace === null || wanted === "none") return "none"
  if (workspace.kind === "folder") return "folder"
  return wanted === "branch" && branch === null ? "isolated" : wanted
}
