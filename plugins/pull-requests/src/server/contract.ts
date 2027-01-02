/** What a connector imports to bring pull requests to Daive (`@daive/plugin-pull-requests/contract`). */
import type { Failure } from "@daive/sdk/plugin"
import { defineContract, type Mirrored } from "@daive/sdk/server"
import type { Effect } from "effect"
import type {
  ChangedFile,
  Check,
  MergeMethod,
  PullRequest,
  PullRequestComment,
  PullRequestDraft,
  PullRequestPlace,
  Verdict,
} from "../shared/pullRequest.ts"

export { authorHref } from "../shared/store.ts"

/** Where pull requests are. Ids are those it gave: whole, with its own id in front. */
export interface PullRequestSource extends Mirrored<PullRequest> {
  /** Where one may be opened. */
  readonly places: Effect.Effect<ReadonlyArray<PullRequestPlace>, Failure>
  readonly comments: (
    pull: PullRequest,
  ) => Effect.Effect<ReadonlyArray<PullRequestComment>, Failure>
  readonly files: (pull: PullRequest) => Effect.Effect<ReadonlyArray<ChangedFile>, Failure>
  readonly comment: (pull: PullRequest, body: string) => Effect.Effect<void, Failure>
  /** Answers a comment about code, in a source whose comments have `replyTo`. */
  readonly reply?: (
    pull: PullRequest,
    comment: string,
    body: string,
  ) => Effect.Effect<void, Failure>
  /** Each of these gives the pull request as it is then. */
  readonly review: (
    pull: PullRequest,
    verdict: Verdict,
    body: string,
  ) => Effect.Effect<PullRequest, Failure>
  /** Refused by the service when `pull.head` is no longer its last commit. */
  readonly merge: (pull: PullRequest, method: MergeMethod) => Effect.Effect<PullRequest, Failure>
  /** What a check wrote, in a source that gives it. */
  readonly log?: (pull: PullRequest, check: Check) => Effect.Effect<string, Failure>
  /** Runs these checks again. */
  readonly rerun?: (pull: PullRequest, checks: ReadonlyArray<Check>) => Effect.Effect<void, Failure>
  /** Makes it go into `base`. */
  readonly moveOnto: (pull: PullRequest, base: string) => Effect.Effect<PullRequest, Failure>
  readonly create: (place: string, draft: PullRequestDraft) => Effect.Effect<PullRequest, Failure>
}

export const PullRequestSources = defineContract<PullRequestSource>()("pull-requests.source")

export {
  ChangedFile,
  Check,
  MergeMethod,
  PullRequest,
  PullRequestComment,
  PullRequestDraft,
  PullRequestPlace,
  Verdict,
} from "../shared/pullRequest.ts"
