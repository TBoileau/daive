import type { Failure } from "@daive/sdk/plugin"
import { Actions, Events, isNews, quoted, type Renewal } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import {
  type Issue,
  type IssueComment,
  type IssueDraft,
  isOpen,
  issueHref,
  StateType,
  titleOf,
} from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { issues } from "../shared/plugin.ts"
import { issuesStore } from "../shared/store.ts"

/** An issue as scripts and agents get it: what people see of it, without what only pages use. */
const told = ({
  id,
  source,
  key,
  title,
  body,
  state,
  priority,
  assignee,
  labels,
  project,
  url,
}: Issue) => ({
  id,
  source,
  key,
  title,
  body,
  state: { name: state.name, type: state.type },
  priority,
  assignee: assignee?.name ?? null,
  labels: [...labels],
  project: project ?? null,
  url,
})

/** What happened to the issues of a source between two reads. */
const eventsOf = (renewal: Renewal<Issue>) => {
  const known = new Map(renewal.before.map((issue) => [issue.id, issue]))
  return renewal.after.flatMap(
    (issue): ReadonlyArray<readonly [keyof typeof issues.events, Issue]> => {
      const was = known.get(issue.id)
      if (was === undefined) return isNews(issue.createdAt, renewal) ? [["created", issue]] : []
      return was.state.type === issue.state.type ? [] : [["moved", issue]]
    },
  )
}

/** Says what each read of a source shows that happened. */
export const makeTell = Effect.map(Events, (events) => {
  const { emit } = events.of(issues)
  return (renewal: Renewal<Issue>) =>
    Effect.forEach(
      eventsOf(renewal),
      ([event, issue]) =>
        emit(event, {
          title: titleOf(issue),
          href: issueHref(issue.id),
          data: told(issue),
          item: { store: issuesStore.id, id: issue.id },
        }),
      { discard: true },
    )
})

/** All there is to know of an issue, for Claude. */
export const whole = (issue: Issue, comments: ReadonlyArray<IssueComment> | null) =>
  [
    `# ${titleOf(issue)}`,
    [
      `State: ${issue.state.name}`,
      ...(issue.labels.length === 0 ? [] : [`Labels: ${issue.labels.join(", ")}`]),
      ...(issue.project === undefined ? [] : [`Project: ${issue.project}`]),
      `Id, for the actions on issues: ${issue.id}`,
      ...(issue.url === null ? [] : [issue.url]),
    ].join("\n"),
    quoted(issue.body),
    ...(comments === null
      ? ["Its comments could not be read."]
      : comments.map(({ author, body }) => `## Comment of ${author}\n\n${quoted(body)}`)),
  ]
    .filter((part) => part !== ">")
    .join("\n\n")

/** What the pages do too. */
interface Deeds {
  readonly all: Effect.Effect<ReadonlyArray<Issue>>
  readonly find: (id: string) => Effect.Effect<Issue, Failure>
  readonly comments: (id: string) => Effect.Effect<ReadonlyArray<IssueComment>, Failure>
  /** Where a new issue goes when nobody says it. */
  readonly target: Effect.Effect<string>
  readonly create: (target: string, draft: IssueDraft) => Effect.Effect<Issue, Failure>
  readonly comment: (id: string, body: string) => Effect.Effect<void, Failure>
  readonly move: (id: string, to: StateType) => Effect.Effect<void, Failure>
}

const byId = { id: Schema.String }
const words = IssuesMessages.text

/** What scripts and agents may do with issues. */
export const offerActions = Effect.fnUntraced(function* (deeds: Deeds) {
  const { provide } = yield* Actions
  yield* provide({
    name: "list",
    title: words("actionList"),
    help: "Gives the open issues, or those that match `search` in their key, title or labels.",
    effect: "read",
    input: Schema.Struct({ search: Schema.optionalKey(Schema.String) }),
    run: ({ search = "" }) =>
      Effect.map(deeds.all, (all) =>
        all
          .filter(({ key, title, labels, state }) =>
            search === ""
              ? isOpen(state.type)
              : [key, title, ...labels].join(" ").toLowerCase().includes(search.toLowerCase()),
          )
          .slice(0, 100)
          .map(told),
      ),
  })
  yield* provide({
    name: "read",
    title: words("actionRead"),
    help: "Gives the issue `id` and its comments.",
    effect: "read",
    input: Schema.Struct(byId),
    run: ({ id }) =>
      Effect.map(
        Effect.all({ issue: deeds.find(id), comments: deeds.comments(id) }),
        ({ issue, comments }) => ({ ...told(issue), comments }),
      ),
  })
  yield* provide({
    name: "create",
    title: words("actionCreate"),
    help: "Creates an issue, where the project creates them unless `target` says otherwise.",
    effect: "write",
    input: Schema.Struct({
      title: Schema.NonEmptyString,
      body: Schema.optionalKey(Schema.String),
      target: Schema.optionalKey(Schema.String),
    }),
    about: ({ title, target }) =>
      Effect.map(target === undefined ? deeds.target : Effect.succeed(target), (where) =>
        words("aboutCreate", { title, where }),
      ),
    run: Effect.fnUntraced(function* ({ title, body = "", target }) {
      const draft = { title, body, priority: 0, mine: false } as const
      return told(yield* deeds.create(target ?? (yield* deeds.target), draft))
    }),
  })
  yield* provide({
    name: "comment",
    title: words("actionComment"),
    help: "Adds a comment, in Markdown, to the issue `id`.",
    effect: "write",
    input: Schema.Struct({ ...byId, body: Schema.NonEmptyString }),
    about: ({ id }) =>
      Effect.map(deeds.find(id), (issue) => words("aboutComment", { issue: titleOf(issue) })),
    run: ({ id, body }) => deeds.comment(id, body),
  })
  yield* provide({
    name: "move",
    title: words("actionMove"),
    help: "Moves the issue `id` to its first state of the type `to`.",
    effect: "write",
    input: Schema.Struct({ ...byId, to: StateType }),
    about: ({ id, to }) =>
      Effect.map(deeds.find(id), (issue) => words("aboutMove", { issue: titleOf(issue), to })),
    run: ({ id, to }) => deeds.move(id, to),
  })
})
