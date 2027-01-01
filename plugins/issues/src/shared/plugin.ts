import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Issue, IssueComment, IssueDraft, IssuePatch, IssueTarget, StateType } from "./issue.ts"
import { IssuesMessages } from "./messages.ts"

/** How fresh what a source gave is. */
export const SourceStatus = Schema.Struct({
  id: Schema.String,
  name: Text,
  readAt: Schema.NullOr(Schema.Number),
  problem: Schema.NullOr(Text),
})
export type SourceStatus = typeof SourceStatus.Type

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
  rpcs: RpcGroup.make(
    Rpc.make("ListIssues", {
      success: Schema.Struct({
        issues: Schema.Array(Issue),
        sources: Schema.Array(SourceStatus),
      }),
    }),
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
    }),
    Rpc.make("CreateIssue", {
      payload: { target: Schema.String, draft: IssueDraft },
      success: Issue,
      error: Failure,
    }),
    Rpc.make("UpdateIssue", { payload: { ...byId, patch: IssuePatch }, error: Failure }),
    /** To the first state of that type where the issue lives. */
    Rpc.make("MoveIssue", { payload: { ...byId, to: StateType }, error: Failure }),
    Rpc.make("CommentIssue", {
      payload: { ...byId, body: Schema.NonEmptyString },
      error: Failure,
    }),
    Rpc.make("RefreshIssues"),
    Rpc.make("ListTargets", {
      success: Schema.Struct({
        targets: Schema.Array(IssueTarget),
        /** Where a new issue goes unless I say otherwise. */
        chosen: Schema.String,
        /** `daive.config.ts` says it. */
        fixed: Schema.Boolean,
      }),
    }),
    Rpc.make("ChooseTarget", { payload: { target: Schema.String }, error: Failure }),
  ),
})
