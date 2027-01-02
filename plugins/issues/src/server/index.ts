import { Failure } from "@daive/sdk/plugin"
import {
  Changes,
  Contracts,
  Documents,
  defineServerPlugin,
  type Feed,
  makeMirror,
  Settings,
  serveStore,
  statusOf,
} from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import {
  byPriority,
  Issue,
  type IssueDraft,
  type IssuePatch,
  type IssueTarget,
  issueHref,
  NOTES_TARGET,
  type StateType,
  titleOf,
} from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { issues } from "../shared/plugin.ts"
import { issuesStore, itemOf } from "../shared/store.ts"
import { makeTell, offerActions, whole } from "./automation.ts"
import { type IssueSource, IssueSources } from "./contract.ts"
import { makeNotes } from "./notes.ts"
import { serveIssueSubjects } from "./subjects.ts"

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
      title: titleOf(issue),
      reason: reasonOf(issue),
      href: issueHref(issue.id),
      at: issue.updatedAt,
      item: itemOf(issue),
      shows: { template: "issues.detail", inputs: { issue: issue.id } },
    }))

/** What answers the pages of the issues, and keeps what the sources hold. */
export const answers = (options: (typeof issues.options)["Type"]) =>
  issues.rpcs.toLayer(
    Effect.gen(function* () {
      const changes = yield* Changes
      const contracts = yield* Contracts
      const documents = yield* Documents
      const settings = (yield* Settings).of(issues)
      const choice = yield* documents.open("choice", Schema.Struct({ target: Schema.String }), {
        target: NOTES_TARGET,
      })

      yield* contracts.provide(IssueSources, yield* makeNotes())
      const mirror = yield* makeMirror({
        name: "read",
        contract: IssueSources,
        item: Issue,
        every: "1 minute",
        waiting: { settings, among: waitingIn },
        onRenewal: yield* makeTell,
      })
      const targetOf = Effect.fnUntraced(function* (source: IssueSource, id: string) {
        return (yield* source.targets).find((target) => target.id === id) ?? null
      })
      const update = (id: string, patch: IssuePatch) =>
        mirror.change(id, (item, source) => source.update(item, patch))
      const create = (target: string, draft: IssueDraft) =>
        mirror.create(target, (source) => source.create(target, draft))
      const comment = Effect.fnUntraced(function* (id: string, body: string) {
        const { item, source } = yield* mirror.find(id)
        yield* source.comment(item, body)
        yield* changes.publish
      })
      const move = Effect.fnUntraced(function* (id: string, to: StateType) {
        const { item, source } = yield* mirror.find(id)
        if (item.state.type === to) return
        const target = yield* targetOf(source, item.target)
        const state = target?.states.find(({ type }) => type === to)
        if (state === undefined) {
          return yield* Failure.of(`${target?.name ?? item.target} has no such state.`)
        }
        yield* update(id, { state: state.id })
      })
      const all = Effect.map(mirror.feeds, (feeds) =>
        feeds.flatMap(({ items }) => items).toSorted(byPriority),
      )
      const chosen = Effect.map(choice.get, ({ target }) => options.createIn ?? target)

      yield* serveStore(issuesStore, {
        items: all,
        tell: (issue) =>
          mirror.find(issue.id).pipe(
            Effect.flatMap(({ source }) => source.comments(issue)),
            Effect.orElseSucceed(() => null),
            Effect.map((comments) => whole(issue, comments)),
          ),
        checkout: ({ repository = null }) => ({ remote: repository, branch: null }),
      })
      yield* serveIssueSubjects(all)
      yield* offerActions({
        all,
        find: (id) => Effect.map(mirror.find(id), ({ item }) => item),
        comments: (id) =>
          Effect.flatMap(mirror.find(id), ({ item, source }) => source.comments(item)),
        target: chosen,
        create,
        comment,
        move,
      })

      return {
        ListIssues: Effect.fnUntraced(function* () {
          return { issues: yield* all, sources: (yield* mirror.feeds).map(statusOf) }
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
        ReadLinks: Effect.fnUntraced(function* ({ id }) {
          const { item, source } = yield* mirror.find(id)
          return source.links === undefined ? null : yield* source.links(item)
        }),
        CreateIssue: ({ target, draft }) => create(target, draft),
        UpdateIssue: ({ id, patch }) => update(id, patch),
        MoveIssue: ({ id, to }) => move(id, to),
        CommentIssue: ({ id, body }) => comment(id, body),
        RefreshIssues: () => mirror.refresh,
        ListTargets: Effect.fnUntraced(function* () {
          const sources = yield* contracts.sources(IssueSources)
          // A source that does not answer offers no place: the others still do.
          const targets = yield* Effect.forEach(
            sources,
            (source) => Effect.orElseSucceed(source.targets, (): ReadonlyArray<IssueTarget> => []),
            { concurrency: "unbounded" },
          )
          return {
            targets: targets.flat(),
            chosen: yield* chosen,
            fixed: options.createIn !== undefined,
          }
        }),
        ChooseTarget: Effect.fnUntraced(function* ({ target }) {
          if (options.createIn !== undefined) {
            return yield* Failure.of("daive.config.ts says where new issues go.")
          }
          yield* choice.update(() => ({ target }))
          yield* changes.publish
        }),
      }
    }),
  )

export default defineServerPlugin(issues, answers)
