import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure, reads, SourceStatus, writes } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import {
  Issue,
  IssueComment,
  IssueDraft,
  IssueLinks,
  IssuePatch,
  IssueTarget,
  LAYOUTS,
  StateType,
} from "./issue.ts"
import { IssuesMessages } from "./messages.ts"
import { issuesStore } from "./store.ts"

const byId = { id: Schema.String }
const words = IssuesMessages.text
const issue = { kind: "reference", of: "issue", label: words("issue") } as const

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
  templates: {
    list: {
      ...{ name: words("issues"), description: words("listHint"), icon: "circle-dot" },
      when: "To show issues: those of a view, as a list or as a board by state.",
      inputs: {
        view: { kind: "view", store: issuesStore.id, label: words("view"), optional: true },
        layout: {
          kind: "choice",
          label: words("layout"),
          initial: "list",
          options: LAYOUTS.map((value) => ({ value, label: words(`layout_${value}`) })),
        },
        most: { kind: "number", label: words("most"), initial: 20, min: 1, max: 200 },
      },
      insteadOf: `${issuesStore.id}.list`,
    },
    detail: {
      ...{ name: words("issue"), description: words("detailHint"), icon: "file-text" },
      when: "To show all of an issue: its text, its comments, what ran on it. It can be changed there.",
      inputs: { issue },
      ...{ least: { w: 4, h: 4 }, size: { w: 8, h: 8 } },
    },
    live: {
      ...{ name: words("live"), description: words("liveHint"), icon: "activity" },
      when: "To follow an issue in a small space: its state, who has it, its pull request, what works on it.",
      inputs: { issue },
      size: { w: 4, h: 4 },
    },
    progress: {
      ...{ name: words("progress"), description: words("progressHint"), icon: "chart-pie" },
      when: "To show how far a project or a milestone is.",
      inputs: {
        project: {
          ...{ kind: "value", store: issuesStore.id, field: "project", optional: true },
          label: words("project"),
        },
        milestone: {
          ...{ kind: "value", store: issuesStore.id, field: "milestone", optional: true },
          label: words("milestone"),
        },
      },
      size: { w: 4, h: 3 },
    },
    dependencies: {
      ...{ name: words("dependencies"), description: words("dependenciesHint") },
      icon: "git-merge",
      when: "To show what blocks an issue, and what it blocks.",
      inputs: { issue },
      size: { w: 4, h: 4 },
    },
    note: {
      ...{ name: words("quickNote"), description: words("quickNoteHint"), icon: "pencil" },
      when: "To let the person write down an issue in one line.",
      places: ["home", "space"],
      size: { w: 4, h: 2 },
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
    Rpc.make("ReadLinks", {
      payload: byId,
      /** `null` when its source does not know. */
      success: Schema.NullOr(IssueLinks),
      error: Failure,
    }).pipe(reads("What blocks an issue, what it blocks, and its pull requests.", "read")),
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
