import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure, reads, SourceStatus, writes } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Issue, IssueComment, IssueDraft, IssuePatch, IssueTarget, StateType } from "./issue.ts"
import { IssuesMessages } from "./messages.ts"
import { issuesStore } from "./store.ts"

const byId = { id: Schema.String }

export const issues = definePlugin("issues", {
  name: IssuesMessages.text("issues"),
  description: IssuesMessages.text("description"),
  options: Schema.Struct({
    /** Where new issues go in this project, for everyone: "linear:ENG". */
    createIn: Schema.optionalKey(Schema.String),
  }),
  settings: {
    waiting: {
      kind: "toggle",
      label: IssuesMessages.text("waitingSetting"),
      help: IssuesMessages.text("waitingSettingHint"),
      initial: true,
    },
  },
  events: {
    created: { title: IssuesMessages.text("eventCreated"), store: issuesStore.id },
    moved: { title: IssuesMessages.text("eventMoved"), store: issuesStore.id },
  },
  rpcs: RpcGroup.make(
    Rpc.make("ListIssues", {
      success: Schema.Struct({
        issues: Schema.Array(Issue),
        sources: Schema.Array(SourceStatus),
      }),
    }).pipe(reads("Every issue as last read, whatever it comes from.", "list")),
    Rpc.make("ReadIssue", {
      payload: byId,
      success: Schema.Struct({
        issue: Issue,
        source: Text,
        /** `null` when its source did not answer: the issue is then what was last read. */
        live: Schema.NullOr(
          Schema.Struct({
            target: Schema.NullOr(IssueTarget),
            comments: Schema.Array(IssueComment),
          }),
        ),
        problem: Schema.NullOr(Text),
      }),
      error: Failure,
    }).pipe(reads("An issue, its comments and the states it may have.", "read")),
    Rpc.make("CreateIssue", {
      payload: { target: Schema.String, draft: IssueDraft },
      success: Issue,
      error: Failure,
    }).pipe(writes("Creates an issue in `target`, one of those ListTargets gives.", "create")),
    // It may change the state too: who may not move an issue may not do it this way.
    Rpc.make("UpdateIssue", { payload: { ...byId, patch: IssuePatch }, error: Failure }).pipe(
      writes("Changes an issue: what `patch` does not say stays as it is.", "move"),
    ),
    /** To the first state of that type where the issue lives. */
    Rpc.make("MoveIssue", { payload: { ...byId, to: StateType }, error: Failure }).pipe(
      writes("Moves an issue to the first state of that type.", "move"),
    ),
    Rpc.make("CommentIssue", {
      payload: { ...byId, body: Schema.NonEmptyString },
      error: Failure,
    }).pipe(writes("Comments on an issue, in Markdown.", "comment")),
    Rpc.make("RefreshIssues").pipe(reads("Reads every source again now.")),
    Rpc.make("ListTargets", {
      success: Schema.Struct({
        targets: Schema.Array(IssueTarget),
        /** Where a new issue goes unless I say otherwise. */
        chosen: Schema.String,
        /** `daive.config.ts` says it. */
        fixed: Schema.Boolean,
      }),
    }).pipe(reads("Where an issue may be created.")),
    Rpc.make("ChooseTarget", { payload: { target: Schema.String }, error: Failure }).pipe(
      writes("Chooses where a new issue goes unless someone says otherwise."),
    ),
  ),
})
