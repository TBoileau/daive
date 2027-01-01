import { Text } from "@daive/sdk/i18n"
import { Schema } from "effect"

const Person = Schema.Struct({ name: Schema.String, avatar: Schema.NullOr(Schema.String) })

export const Check = Schema.Struct({
  name: Schema.String,
  state: Schema.Literals(["pending", "passed", "failed"]),
  url: Schema.NullOr(Schema.String),
  /** What its source knows it by, when its log can be read there and it can run again. */
  run: Schema.optionalKey(Schema.String),
})
export type Check = typeof Check.Type

/** What a source knows of a pull request: facts only. What they mean is in `rules.ts`. */
export const PullRequest = Schema.Struct({
  /** `<source>:<id in the source>`. */
  id: Schema.String,
  source: Schema.String,
  /** The place it is in, as `PullRequestPlace.id`. */
  place: Schema.String,
  /** What people call it: `api#12`. */
  key: Schema.String,
  title: Schema.String,
  /** Markdown. */
  body: Schema.String,
  url: Schema.String,
  state: Schema.Literals(["open", "merged", "closed"]),
  draft: Schema.Boolean,
  author: Person,
  /** Opened by the person Daive runs for. */
  mine: Schema.Boolean,
  /** My review is asked. */
  reviewAsked: Schema.Boolean,
  /** Those whose review is asked, in a source that says it. */
  reviewers: Schema.optionalKey(Schema.Array(Schema.String)),
  /** Where its repository is cloned from: `https://host/acme/api`. */
  repository: Schema.optionalKey(Schema.String),
  branch: Schema.String,
  /** Its branch is in a copy of the repository: nothing here is stacked on it. */
  fork: Schema.Boolean,
  /** What it is merged into. */
  base: Schema.String,
  /** The commit at the end of its branch: what I saw is what I merge. */
  head: Schema.String,
  /** What the reviews come to. `none`: nobody has to review it. */
  review: Schema.Literals(["none", "required", "approved", "changes"]),
  /** Threads nobody resolved. */
  openThreads: Schema.Number,
  checks: Schema.Array(Check),
  /** `null` while the service works it out. */
  conflicts: Schema.NullOr(Schema.Boolean),
  additions: Schema.Number,
  deletions: Schema.Number,
  createdAt: Schema.Number,
  updatedAt: Schema.Number,
})
export type PullRequest = typeof PullRequest.Type

export const PullRequestComment = Schema.Struct({
  id: Schema.String,
  author: Schema.String,
  /** Markdown. */
  body: Schema.String,
  at: Schema.Number,
  /** What a review decided, said with this comment. */
  verdict: Schema.NullOr(Schema.Literals(["approved", "changes"])),
  /** The lines it is about: `src/cart.ts:12`. */
  where: Schema.NullOr(Schema.String),
  /** The code it is about as it was then, as a patch whose last line is the one it speaks of. */
  code: Schema.optionalKey(Schema.String),
  /** The first comment of its conversation, when it answers one. */
  replyTo: Schema.optionalKey(Schema.String),
})
export type PullRequestComment = typeof PullRequestComment.Type

export const ChangedFile = Schema.Struct({
  path: Schema.String,
  additions: Schema.Number,
  deletions: Schema.Number,
  /** Its hunks, as git writes them; `null` when it is too large, or not text. */
  patch: Schema.NullOr(Schema.String),
})
export type ChangedFile = typeof ChangedFile.Type

/** A repository where a pull request may be opened. */
export const PullRequestPlace = Schema.Struct({
  /** `<source>:<id in the source>`. */
  id: Schema.String,
  name: Schema.String,
  base: Schema.String,
  branches: Schema.Array(Schema.String),
})
export type PullRequestPlace = typeof PullRequestPlace.Type

export const PullRequestDraft = Schema.Struct({
  title: Schema.NonEmptyString,
  body: Schema.String,
  branch: Schema.NonEmptyString,
  base: Schema.NonEmptyString,
  draft: Schema.Boolean,
})
export type PullRequestDraft = typeof PullRequestDraft.Type

export const Verdict = Schema.Literals(["approve", "changes", "comment"])
export type Verdict = typeof Verdict.Type

export const MergeMethod = Schema.Literals(["squash", "merge", "rebase"])
export type MergeMethod = typeof MergeMethod.Type

/** One stacked on what was merged, that could not be moved onto its base. */
export const Unmoved = Schema.Struct({ key: Schema.String, reason: Text })
export type Unmoved = typeof Unmoved.Type

export const pullHref = (id: string) => `/pull-requests/${encodeURIComponent(id)}`
export const titleOf = ({ key, title }: Pick<PullRequest, "key" | "title">) => `${key} ${title}`
