import { Failure } from "@daive/sdk/plugin"
import {
  Contracts,
  Documents,
  defineServerPlugin,
  type Feed,
  makeMirror,
  Settings,
  Waiting,
} from "@daive/sdk/server"
import { Effect, Schema, Stream } from "effect"
import { byPriority, Issue, type IssuePatch, type IssueTarget } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { issues } from "../shared/plugin.ts"
import { type IssueSource, IssueSources } from "./contract.ts"
import { makeNotes, NOTES_TARGET } from "./notes.ts"

const reasonOf = ({ priority, state }: Issue) =>
  IssuesMessages.text(
    priority === 1 ? "waitsUrgent" : state.type === "started" ? "waitsStarted" : "waitsTodo",
  )

/** My issues that are to do or in progress, the most pressing first. */
const waitingIn = (feeds: ReadonlyArray<Feed<Issue, IssueSource>>) =>
  feeds
    .flatMap(({ items }) => items)
    .filter(({ mine, state }) => mine && (state.type === "todo" || state.type === "started"))
    .toSorted(byPriority)
    .map((issue) => ({
      id: issue.id,
      title: `${issue.key} ${issue.title}`,
      reason: reasonOf(issue),
      href: `/issues/${encodeURIComponent(issue.id)}`,
      at: issue.updatedAt,
    }))

/** What answers the pages of the issues, and keeps what the sources hold. */
export const answers = (options: (typeof issues.options)["Type"]) =>
  issues.rpcs.toLayer(
    Effect.gen(function* () {
      const contracts = yield* Contracts
      const documents = yield* Documents
      const waiting = yield* Waiting
      const settings = (yield* Settings).of(issues)
      const choice = yield* documents.open("choice", Schema.Struct({ target: Schema.String }), {
        target: NOTES_TARGET,
      })

      const showWaiting = Effect.fnUntraced(function* (
        feeds: ReadonlyArray<Feed<Issue, IssueSource>>,
      ) {
        const { waiting: wanted } = yield* settings.get
        yield* waiting.show(wanted ? waitingIn(feeds) : [])
      })
      yield* contracts.provide(IssueSources, yield* makeNotes())
      const mirror = yield* makeMirror({
        name: "read",
        contract: IssueSources,
        item: Issue,
        every: "1 minute",
        onChange: showWaiting,
      })
      yield* settings.changes.pipe(
        Stream.runForEach(() => Effect.flatMap(mirror.feeds, showWaiting)),
        Effect.forkScoped,
      )

      const targetOf = Effect.fnUntraced(function* (source: IssueSource, id: string) {
        return (yield* source.targets).find((target) => target.id === id) ?? null
      })
      const update = Effect.fnUntraced(function* (id: string, patch: IssuePatch) {
        const { item, source } = yield* mirror.find(id)
        yield* mirror.put(source.id, yield* source.update(item, patch))
      })

      return {
        ListIssues: Effect.fnUntraced(function* () {
          const feeds = yield* mirror.feeds
          return {
            issues: feeds.flatMap(({ items }) => items).toSorted(byPriority),
            sources: feeds.map(({ source: { id, name }, readAt, problem }) => ({
              id,
              name,
              readAt,
              problem,
            })),
          }
        }),
        ReadIssue: Effect.fnUntraced(function* ({ id }) {
          const { item: issue, source } = yield* mirror.find(id)
          const live = yield* Effect.all(
            { target: targetOf(source, issue.target), comments: source.comments(issue) },
            { concurrency: "unbounded" },
          ).pipe(Effect.result)
          return live._tag === "Success"
            ? { issue, source: source.name, live: live.success, problem: null }
            : { issue, source: source.name, live: null, problem: live.failure.reason }
        }),
        CreateIssue: Effect.fnUntraced(function* ({ target, draft }) {
          const sources = yield* contracts.sources(IssueSources)
          const source = sources.find(({ id }) => target.startsWith(`${id}:`))
          if (source === undefined) return yield* Failure.of(`Nothing holds "${target}" now.`)
          const issue = yield* source.create(target, draft)
          yield* mirror.put(source.id, issue)
          return issue
        }),
        UpdateIssue: ({ id, patch }) => update(id, patch),
        MoveIssue: Effect.fnUntraced(function* ({ id, to }) {
          const { item, source } = yield* mirror.find(id)
          if (item.state.type === to) return
          const target = yield* targetOf(source, item.target)
          const state = target?.states.find(({ type }) => type === to)
          if (state === undefined) {
            return yield* Failure.of(`${target?.name ?? item.target} has no such state.`)
          }
          yield* update(id, { state: state.id })
        }),
        CommentIssue: Effect.fnUntraced(function* ({ id, body }) {
          const { item, source } = yield* mirror.find(id)
          yield* source.comment(item, body)
          yield* mirror.put(source.id, item)
        }),
        RefreshIssues: () => mirror.refresh,
        ListTargets: Effect.fnUntraced(function* () {
          const sources = yield* contracts.sources(IssueSources)
          // A source that does not answer offers no place: the others still do.
          const targets = yield* Effect.forEach(
            sources,
            (source) => Effect.orElseSucceed(source.targets, (): ReadonlyArray<IssueTarget> => []),
            { concurrency: "unbounded" },
          )
          const fixed = options.createIn
          return {
            targets: targets.flat(),
            chosen: fixed ?? (yield* choice.get).target,
            fixed: fixed !== undefined,
          }
        }),
        ChooseTarget: Effect.fnUntraced(function* ({ target }) {
          if (options.createIn !== undefined) {
            return yield* Failure.of("daive.config.ts says where new issues go.")
          }
          yield* choice.update(() => ({ target }))
        }),
      }
    }),
  )

export default defineServerPlugin(issues, answers)
