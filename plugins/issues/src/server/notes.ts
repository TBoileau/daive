import { Failure } from "@daive/sdk/plugin"
import { Documents } from "@daive/sdk/server"
import { Clock, Effect, Schema, Stream } from "effect"
import {
  Issue,
  IssueComment,
  type IssueDraft,
  type IssuePatch,
  type IssueState,
  STATE_TYPES,
} from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import type { IssueSource } from "./contract.ts"

const SOURCE = "notes"
/** The one place a note may be created in, and the one a new issue goes to unless told otherwise. */
export const NOTES_TARGET = `${SOURCE}:notes`

const NAMES = {
  backlog: "Backlog",
  todo: "To do",
  started: "In progress",
  done: "Done",
  canceled: "Canceled",
} as const
const STATES: ReadonlyArray<IssueState> = STATE_TYPES.map((type) => ({
  id: type,
  name: NAMES[type],
  type,
}))
const TODO: IssueState = { id: "todo", name: NAMES.todo, type: "todo" }

const Notes = Schema.Struct({
  /** The number of the next one: none is given twice. */
  next: Schema.Number,
  notes: Schema.Array(Schema.Struct({ issue: Issue, comments: Schema.Array(IssueComment) })),
})

/** The issues kept on this computer, for a project that has no other place. */
export const makeNotes = Effect.fn("makeNotes")(function* () {
  const documents = yield* Documents
  const kept = yield* documents.open("notes", Notes, { next: 1, notes: [] })

  const edit = Effect.fnUntraced(function* (
    id: string,
    change: (note: (typeof Notes.Type)["notes"][number], now: number) => typeof note,
  ) {
    const now = yield* Clock.currentTimeMillis
    const { notes } = yield* kept.update((all) => ({
      ...all,
      notes: all.notes.map((note) => (note.issue.id === id ? change(note, now) : note)),
    }))
    const note = notes.find((one) => one.issue.id === id)
    return note ?? (yield* Failure.of("This note is gone."))
  })

  const source: IssueSource = {
    id: SOURCE,
    name: IssuesMessages.text("notes"),
    list: Effect.map(kept.get, ({ notes }) => notes.map(({ issue }) => issue)),
    changes: Stream.drop(kept.changes, 1),
    targets: Effect.succeed([
      { id: NOTES_TARGET, name: "My notes", states: STATES, priorities: true },
    ]),
    comments: ({ id }) =>
      Effect.map(
        kept.get,
        ({ notes }) => notes.find(({ issue }) => issue.id === id)?.comments ?? [],
      ),
    create: Effect.fn("notes.create")(function* (_target: string, draft: IssueDraft) {
      const now = yield* Clock.currentTimeMillis
      const { notes } = yield* kept.update(({ next, notes: before }) => ({
        next: next + 1,
        notes: [
          {
            issue: {
              ...draft,
              id: `${SOURCE}:${next}`,
              source: SOURCE,
              target: NOTES_TARGET,
              key: `NOTE-${next}`,
              state: TODO,
              assignee: null,
              labels: [],
              url: null,
              createdAt: now,
              updatedAt: now,
              extras: [],
            },
            comments: [],
          },
          ...before,
        ],
      }))
      const [created] = notes
      return created === undefined ? yield* Failure.of("The note was not kept.") : created.issue
    }),
    update: Effect.fn("notes.update")(function* (issue: Issue, patch: IssuePatch) {
      const { state: to, ...rest } = patch
      const state = STATES.find(({ id }) => id === to)
      const note = yield* edit(issue.id, (one, now) => ({
        ...one,
        issue: {
          ...one.issue,
          ...rest,
          ...(state === undefined ? {} : { state }),
          updatedAt: now,
        },
      }))
      return note.issue
    }),
    comment: (issue, body) =>
      edit(issue.id, (note, now) => ({
        issue: { ...note.issue, updatedAt: now },
        comments: [
          ...note.comments,
          { id: String(note.comments.length + 1), author: "Me", body, at: now },
        ],
      })).pipe(Effect.asVoid),
  }
  return source
})
