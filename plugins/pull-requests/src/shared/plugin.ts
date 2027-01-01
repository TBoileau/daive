import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure, reads, SourceStatus, writes } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { PullRequestsMessages } from "./messages.ts"
import {
  ChangedFile,
  PullRequest,
  PullRequestComment,
  PullRequestDraft,
  PullRequestPlace,
  Unmoved,
  Verdict,
} from "./pullRequest.ts"
import { pullsStore } from "./store.ts"

const byId = { id: Schema.String }
const words = PullRequestsMessages.text

/** One, with what its page shows around it. */
export const PullRequestDetails = Schema.Struct({
  pull: PullRequest,
  source: Text,
  /** The stack it is in, the lowest first, each with what `rules.ts` needs. */
  stack: Schema.Array(PullRequest),
  /** `null` when its source did not answer. */
  live: Schema.NullOr(
    Schema.Struct({
      comments: Schema.Array(PullRequestComment),
      files: Schema.Array(ChangedFile),
    }),
  ),
  problem: Schema.NullOr(Text),
})
export type PullRequestDetails = typeof PullRequestDetails.Type

export const pullRequests = definePlugin("pull-requests", {
  name: words("pullRequests"),
  description: words("description"),
  settings: {
    mergeWith: {
      kind: "choice",
      label: words("mergeWith"),
      help: words("mergeWithHint"),
      initial: "squash",
      options: [
        { value: "squash", label: words("squash") },
        { value: "merge", label: words("mergeCommit") },
        { value: "rebase", label: words("rebase") },
      ],
    },
    waiting: {
      kind: "toggle",
      label: words("waitingSetting"),
      help: words("waitingSettingHint"),
      initial: true,
    },
  },
  events: {
    opened: { title: words("eventOpened"), store: pullsStore.id },
    reviewAsked: { title: words("eventReviewAsked"), store: pullsStore.id },
    checksFailed: { title: words("eventChecksFailed"), store: pullsStore.id },
    merged: { title: words("eventMerged"), store: pullsStore.id },
  },
  rpcs: RpcGroup.make(
    Rpc.make("ListPullRequests", {
      success: Schema.Struct({
        pulls: Schema.Array(PullRequest),
        sources: Schema.Array(SourceStatus),
      }),
    }).pipe(reads("Every pull request as last read, whatever it comes from.", "list")),
    Rpc.make("ReadPullRequest", {
      payload: byId,
      success: PullRequestDetails,
      error: Failure,
    }).pipe(reads("A pull request, its stack, its comments and its files.", "read")),
    Rpc.make("CommentPullRequest", {
      payload: { ...byId, body: Schema.NonEmptyString },
      error: Failure,
    }).pipe(writes("Comments on a pull request, in Markdown.", "comment")),
    Rpc.make("ReviewPullRequest", {
      payload: { ...byId, verdict: Verdict, body: Schema.String },
      error: Failure,
    }).pipe(writes("Reviews a pull request in my name.", "review")),
    Rpc.make("MergePullRequest", {
      payload: {
        ...byId,
        /** The commit I saw. Another one since then, and nothing is merged. */
        head: Schema.String,
        /** Those stacked on it then go into its base, instead of its branch. */
        moveChildren: Schema.Boolean,
      },
      success: Schema.Array(Unmoved),
      error: Failure,
    }).pipe(writes("Merges a pull request nothing blocks.", "merge")),
    Rpc.make("ListPlaces", { success: Schema.Array(PullRequestPlace), error: Failure }).pipe(
      reads("The repositories where a pull request may be opened, and their branches."),
    ),
    Rpc.make("CreatePullRequest", {
      payload: { place: Schema.String, draft: PullRequestDraft },
      success: PullRequest,
      error: Failure,
    }).pipe(writes("Opens a pull request from a branch that is pushed.", "create")),
    Rpc.make("RefreshPullRequests").pipe(reads("Reads every source again now.")),
  ),
})
