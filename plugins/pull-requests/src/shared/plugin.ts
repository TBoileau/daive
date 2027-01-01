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
const pullRequest = { kind: "reference", of: "pr", label: words("pullRequest") } as const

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
  templates: {
    list: {
      ...{ name: words("pullRequests"), description: words("listHint"), icon: "git-pull-request" },
      when: "To show pull requests: those of a view, such as the ones to review or ready to merge.",
      inputs: {
        view: { kind: "view", store: pullsStore.id, label: words("view"), optional: true },
        most: { kind: "number", label: words("most"), initial: 20, min: 1, max: 200 },
      },
      insteadOf: `${pullsStore.id}.list`,
      size: { w: 8, h: 5 },
      atHome: { view: "pull-requests.mine" },
    },
    detail: {
      ...{ name: words("pullRequest"), description: words("detailHint"), icon: "file-diff" },
      when: "To show all of a pull request: its text, its comments, its changes, its checks.",
      inputs: { pull: pullRequest },
      ...{ least: { w: 4, h: 4 }, size: { w: 8, h: 8 } },
    },
    live: {
      ...{ name: words("live"), description: words("liveHint"), icon: "activity" },
      when: "To follow a pull request in a small space, with what keeps it from being merged.",
      inputs: { pull: pullRequest },
      size: { w: 4, h: 5 },
    },
    checks: {
      ...{ name: words("liveChecks"), description: words("liveChecksHint"), icon: "list-checks" },
      when: "To follow the checks of a pull request, with the end of the log of one that failed.",
      inputs: { pull: pullRequest },
      size: { w: 6, h: 5 },
    },
    stack: {
      ...{ name: words("stackOf"), description: words("stackHint"), icon: "layers" },
      when: "To show the pull requests stacked on each other, in the order they are merged.",
      inputs: { pull: pullRequest },
      size: { w: 4, h: 4 },
    },
    thread: {
      ...{ name: words("thread"), description: words("threadHint"), icon: "message-square" },
      when: "To show one comment of a pull request with the code it is about.",
      inputs: {
        pull: pullRequest,
        comment: {
          kind: "text",
          label: words("commentId"),
          help: words("commentIdHint"),
          initial: "",
        },
      },
      size: { w: 6, h: 7 },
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
      payload: {
        ...byId,
        body: Schema.NonEmptyString,
        /** The first comment of the conversation it answers. */
        replyTo: Schema.optionalKey(Schema.String),
      },
      error: Failure,
    }).pipe(writes("Comments on a pull request, in Markdown.", "comment")),
    Rpc.make("ReviewPullRequest", {
      payload: { ...byId, verdict: Verdict, body: Schema.String },
      error: Failure,
    }).pipe(writes("Reviews a pull request in my name.", "review")),
    Rpc.make("ReadCheckLog", {
      payload: { ...byId, run: Schema.String },
      /** `null` when its source does not give it. */
      success: Schema.NullOr(Schema.String),
      error: Failure,
    }).pipe(reads("The end of what a check of a pull request wrote, by its `run`.")),
    Rpc.make("RerunChecks", { payload: byId, error: Failure }).pipe(
      writes("Runs again the checks of a pull request that failed.", "rerun"),
    ),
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
