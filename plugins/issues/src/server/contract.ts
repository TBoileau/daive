/** What a connector imports to bring issues to Daive (`@daive/plugin-issues/contract`). */
import type { Failure } from "@daive/sdk/plugin"
import { defineContract, type Mirrored } from "@daive/sdk/server"
import type { Effect } from "effect"
import type {
  Issue,
  IssueComment,
  IssueDraft,
  IssueLinks,
  IssuePatch,
  IssueTarget,
} from "../shared/issue.ts"

export { assignedHref } from "../shared/store.ts"

/** Where issues are kept. Ids are those it gave: whole, with its own id in front. */
export interface IssueSource extends Mirrored<Issue> {
  /** Where an issue may be created, and the states each place has. */
  readonly targets: Effect.Effect<ReadonlyArray<IssueTarget>, Failure>
  readonly comments: (issue: Issue) => Effect.Effect<ReadonlyArray<IssueComment>, Failure>
  /** What it is tied to, in a source that knows. */
  readonly links?: (issue: Issue) => Effect.Effect<IssueLinks, Failure>
  readonly create: (target: string, draft: IssueDraft) => Effect.Effect<Issue, Failure>
  /** Gives the issue as it is then. */
  readonly update: (issue: Issue, patch: IssuePatch) => Effect.Effect<Issue, Failure>
  readonly comment: (issue: Issue, body: string) => Effect.Effect<void, Failure>
}

export const IssueSources = defineContract<IssueSource>()("issues.source")

export {
  Issue,
  IssueComment,
  IssueDraft,
  IssueLinks,
  IssuePatch,
  IssueState,
  IssueTarget,
  isOpen,
  Linked,
  Priority,
  StateType,
} from "../shared/issue.ts"
