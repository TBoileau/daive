import { Text } from "@daive/sdk/i18n"
import { Schema } from "effect"

/** The one place a note may be created in, and where a new issue goes unless told otherwise. */
export const NOTES_TARGET = "notes:notes"

/** What every state comes down to, whatever a source calls its own; in the order work goes. */
export const STATE_TYPES = ["backlog", "todo", "started", "done", "canceled"] as const
export const StateType = Schema.Literals(STATE_TYPES)
export type StateType = typeof StateType.Type

export const IssueState = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: StateType,
})
export type IssueState = typeof IssueState.Type

/** 0 none, 1 urgent, 2 high, 3 medium, 4 low. */
export const Priority = Schema.Literals([0, 1, 2, 3, 4])
export type Priority = typeof Priority.Type

/** A field only one source has: a cycle, an estimate. It is shown as it is. */
export const Extra = Schema.Struct({
  label: Text,
  value: Schema.String,
  url: Schema.NullOr(Schema.String),
})
export type Extra = typeof Extra.Type

export const Issue = Schema.Struct({
  /** `<source>:<id in the source>`. */
  id: Schema.String,
  source: Schema.String,
  /** Where it lives in its source, as `IssueTarget.id`. */
  target: Schema.String,
  /** What people call it: `ENG-12`, `api#7`. */
  key: Schema.String,
  title: Schema.String,
  /** Markdown. */
  body: Schema.String,
  state: IssueState,
  priority: Priority,
  assignee: Schema.NullOr(
    Schema.Struct({ name: Schema.String, avatar: Schema.NullOr(Schema.String) }),
  ),
  /** Assigned to the person Daive runs for. */
  mine: Schema.Boolean,
  labels: Schema.Array(Schema.String),
  /** What it is part of, in a source that has projects. */
  project: Schema.optionalKey(Schema.String),
  /** The step of its project it is for, in a source that has some. */
  milestone: Schema.optionalKey(Schema.String),
  /** Those of the two its source says are over. */
  closed: Schema.optionalKey(Schema.Array(Schema.Literals(["project", "milestone"]))),
  /** The addresses of the pull requests written for it, in a source that lists them with it. */
  pullRequests: Schema.optionalKey(Schema.Array(Schema.String)),
  /** Where the code it is about is cloned from, in a source that knows: `https://host/acme/api`. */
  repository: Schema.optionalKey(Schema.String),
  /** Its page in its source, when there is one. */
  url: Schema.NullOr(Schema.String),
  createdAt: Schema.Number,
  updatedAt: Schema.Number,
  extras: Schema.Array(Extra),
})
export type Issue = typeof Issue.Type

export const IssueComment = Schema.Struct({
  id: Schema.String,
  author: Schema.String,
  /** Markdown. */
  body: Schema.String,
  at: Schema.Number,
})
export type IssueComment = typeof IssueComment.Type

/** Something an issue is tied to, as its source says it. */
export const Linked = Schema.Struct({
  /** `<source>:<id in the source>`. */
  id: Schema.String,
  key: Schema.String,
  title: Schema.String,
  /** Done, merged or closed; `null` when the source does not say. */
  over: Schema.NullOr(Schema.Boolean),
  url: Schema.String,
})
export type Linked = typeof Linked.Type

/** What an issue waits for, what waits for it, and the code written for it. */
export const IssueLinks = Schema.Struct({
  /** These two are `null` where its service has no such thing. */
  blockedBy: Schema.NullOr(Schema.Array(Linked)),
  blocks: Schema.NullOr(Schema.Array(Linked)),
  pullRequests: Schema.Array(Linked),
})
export type IssueLinks = typeof IssueLinks.Type

/** A place where an issue may be created: a team, a repository, my notes. */
export const IssueTarget = Schema.Struct({
  /** `<source>:<id in the source>`. */
  id: Schema.String,
  name: Schema.String,
  states: Schema.Array(IssueState),
  /** Without it, priorities are not offered. */
  priorities: Schema.Boolean,
})
export type IssueTarget = typeof IssueTarget.Type

export const IssueDraft = Schema.Struct({
  title: Schema.NonEmptyString,
  body: Schema.String,
  priority: Priority,
  mine: Schema.Boolean,
})
export type IssueDraft = typeof IssueDraft.Type

/** What changes of an issue: what is absent stays as it is. */
export const IssuePatch = Schema.Struct({
  title: Schema.optionalKey(Schema.NonEmptyString),
  body: Schema.optionalKey(Schema.String),
  /** The id of a state of its target. */
  state: Schema.optionalKey(Schema.String),
  priority: Schema.optionalKey(Priority),
  mine: Schema.optionalKey(Schema.Boolean),
})
export type IssuePatch = typeof IssuePatch.Type

/** How a list of issues is drawn. */
export const LAYOUTS = ["list", "board"] as const
export type Layout = (typeof LAYOUTS)[number]

export const isOpen = (type: StateType) => type !== "done" && type !== "canceled"

export const issueHref = (id: string) => `/issues/${encodeURIComponent(id)}`
export const titleOf = ({ key, title }: Pick<Issue, "key" | "title">) => `${key} ${title}`

/** Urgent first and no priority last; then the one that moved last. */
export const byPriority = (a: Issue, b: Issue) =>
  (a.priority || 5) - (b.priority || 5) || b.updatedAt - a.updatedAt
