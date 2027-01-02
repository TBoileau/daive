import { randomUUID } from "node:crypto"
import { literal, type Text } from "@daive/sdk/i18n"
import { Failure, type ValuesOf, type WaitingItem } from "@daive/sdk/plugin"
import { jsonSchemaOf, readValue } from "@daive/sdk/schema"
import {
  Documents,
  type RunContext,
  type RunnableKind,
  Waiting,
  type WorkItem,
} from "@daive/sdk/server"
import type { Runnable } from "@daive/sdk/work"
import { Cause, Clock, Deferred, Effect, Exit, FiberMap, Result, Schema } from "effect"
import {
  type ActionEntry,
  type Answer,
  type automations,
  type Happening,
  Run,
  type RunEntry,
  type RunSummary,
  runHref,
  type Starter,
  waitingIn,
} from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { Permission } from "../../shared/permission.ts"
import type { ClaudeCode } from "../claude/ClaudeCode.ts"
import { cut } from "../cut.ts"
import type { Data } from "../data/makeData.ts"
import { byShort } from "../shortOf.ts"
import type { Stores } from "../work/makeStores.ts"
import { type AutomationHub, offerOf, readInput } from "./AutomationHub.ts"
import { Caller, type Station } from "./Caller.ts"
import type { Permissions } from "./makePermissions.ts"
import { promptOf } from "./promptOf.ts"

const words = AutomationsMessages.text

/** How much of a run is kept: its end says more than its middle. */
const ENTRIES_KEPT = 500
const TEXT_KEPT = 4000

interface RunParts {
  readonly hub: AutomationHub["Service"]
  readonly claude: ClaudeCode["Service"]
  readonly permissions: Permissions
  readonly data: Data
  readonly stores: Stores
  readonly settings: Effect.Effect<ValuesOf<typeof automations.settings>>
  /** Says that they changed. They do so at each step, which is nothing to what only names one. */
  readonly publish: Effect.Effect<void>
  /** What one cost, in dollars, and who started it. */
  readonly spent: (by: Starter, cost: number) => Effect.Effect<void>
  /** Once it is over, whatever became of it. */
  readonly leave: (at: Station) => Effect.Effect<void>
}

/** What is asked to run, and who asks. */
export interface Asked {
  readonly kind: Pick<RunnableKind, "id" | "run">
  readonly runnable: Pick<Runnable, "id" | "name" | "actions" | "inputs" | "outputs" | "digest">
  readonly by: Starter
  readonly event: Happening | null
  readonly item: WorkItem | null
  readonly inputs: Readonly<Record<string, Schema.Json>>
}

/** What is asked to run, once it is known where. */
export interface Job extends Asked {
  readonly at: Station
  /** How many runs are above it. */
  readonly depth?: number
}

/** What the runs wait for, as the home page shows it. */
const asksOf = (runs: ReadonlyArray<Run>): ReadonlyArray<WaitingItem> =>
  runs.flatMap((run) =>
    waitingIn(run).map(({ id, about, at }) => ({
      id,
      title: run.name,
      reason: about,
      href: runHref(run.id),
      at,
      from: { name: run.name, href: runHref(run.id) },
      ...(run.item === null ? {} : { item: { store: run.item.store, id: run.item.id } }),
    })),
  )

/** Something that waits for my answer, and what the longer answers do first. */
interface Question {
  readonly answer: Deferred.Deferred<Answer>
  readonly run: string
  readonly always: Effect.Effect<void>
}

const isPending = ({ outcome }: ActionEntry) => outcome === "waiting" || outcome === "running"

const summaryOf = (run: Run): RunSummary => {
  const { id, kind, runnable, name, by, item, workspace, branch } = run
  const { startedAt, endedAt, status } = run
  return {
    ...{ id, kind, runnable, name, by, item, workspace, branch, startedAt, endedAt, status },
    waits: waitingIn(run).length > 0,
  }
}

/** The runs of the agents and the scripts: what each one does, and what it asks me. */
export const makeRuns = Effect.fn("makeRuns")(function* ({
  hub,
  claude,
  permissions,
  data,
  stores,
  settings,
  publish,
  spent,
  leave,
}: RunParts) {
  const { rules } = permissions
  const waiting = yield* Waiting
  const documents = yield* Documents
  const kept = yield* documents.open("runs", Schema.Array(Run), [])
  const fibers = yield* FiberMap.make<string>()
  /** What waits for my answer, by entry. */
  const questions = new Map<string, Question>()
  /** How the auto mode of each run is turned on. */
  const autos = new Map<string, Effect.Effect<void, Failure>>()

  // A run that cannot be kept is stopped: nobody could say what it did.
  const update = (change: (runs: ReadonlyArray<Run>) => ReadonlyArray<Run>) =>
    Effect.gen(function* () {
      const before = yield* kept.get
      const runs = yield* Effect.orDie(kept.update(change))
      const [asked, asks] = [asksOf(before), asksOf(runs)]
      if (asks.map(({ id }) => id).join() !== asked.map(({ id }) => id).join()) {
        yield* waiting.show(asks)
      }
      yield* publish
    })
  const edit = (id: string, change: (run: Run) => Run) =>
    update((runs) => runs.map((run) => (run.id === id ? change(run) : run)))
  const add = (id: string, added: ReadonlyArray<RunEntry>) =>
    edit(id, (run) => {
      const entries = [...run.entries, ...added]
      const from = entries.length - ENTRIES_KEPT
      return {
        ...run,
        // One that is not over stays: I may have to answer it.
        entries: entries.filter(
          (entry, index) => index >= from || (entry.kind === "action" && isPending(entry)),
        ),
      }
    })
  const settle = (id: string, entry: string, next: Pick<ActionEntry, "outcome" | "problem">) =>
    edit(id, (run) => ({
      ...run,
      entries: run.entries.map((one) => (one.id === entry ? { ...one, ...next } : one)),
    }))
  const end = Effect.fnUntraced(function* (
    id: string,
    status: Exclude<Run["status"], "running">,
    problem: Text | null,
  ) {
    const endedAt = yield* Clock.currentTimeMillis
    yield* edit(id, (run) => ({
      ...run,
      status,
      problem,
      endedAt,
      entries: run.entries.map((entry) =>
        entry.kind === "text"
          ? entry
          : entry.outcome === "waiting"
            ? { ...entry, outcome: "refused" }
            : entry.outcome === "running"
              ? { ...entry, outcome: "cut", problem: words("cut") }
              : entry,
      ),
    }))
  })

  // Said before any plugin: what a run waits for comes first on the home page.
  yield* waiting.show([])
  for (const run of yield* kept.get) {
    if (run.status === "running") yield* end(run.id, "stopped", words("daiveStopped"))
  }

  /** Writes what is about to be done, and asks me first when `permission` says so. */
  const asked = Effect.fnUntraced(function* (
    run: string,
    permission: Permission,
    what: Pick<ActionEntry, "action" | "about" | "input" | "always"> &
      Partial<Pick<ActionEntry, "problem">>,
    always: Effect.Effect<void>,
  ) {
    const entry = randomUUID()
    const unasked = permission === "ask" && (yield* settings).mode === "refuse"
    const refuse = (problem: Text) => settle(run, entry, { outcome: "refused", problem })
    yield* add(run, [
      {
        kind: "action",
        id: entry,
        at: yield* Clock.currentTimeMillis,
        problem: null,
        ...what,
        outcome: permission === "ask" && !unasked ? "waiting" : "running",
      },
    ])
    if (permission === "deny") {
      yield* refuse(words("neverAllowed"))
      return yield* new Failure({ reason: literal("The person never allows this.") })
    }
    if (unasked) {
      yield* refuse(words("refusedByMode"))
      return yield* new Failure({ reason: literal("The person does not allow this.") })
    }
    if (permission === "ask") {
      const answer = yield* Deferred.make<Answer>()
      questions.set(entry, { answer, run, always })
      const said = yield* Deferred.await(answer).pipe(
        Effect.ensuring(Effect.sync(() => void questions.delete(entry))),
      )
      if (said === "no") {
        yield* refuse(words("refusedByMe"))
        return yield* new Failure({ reason: literal("The person refused.") })
      }
      yield* settle(run, entry, { outcome: "running", problem: null })
    }
    return entry
  })

  const act = (run: string, { runnable, at, item, depth = 0 }: Job) =>
    Effect.fnUntraced(function* (id: string, given: unknown, judged = false) {
      if (!runnable.actions.includes(id)) {
        return yield* Failure.of(`${runnable.name} does not declare "${id}".`)
      }
      const offered = yield* hub.action(id)
      const { action } = offered
      const input = yield* readInput(id, action.input)(given)
      const permission = yield* permissions.of(offered)
      const safe = permission === "ask" && judged && (yield* find(run)).auto === true
      const entry = yield* asked(
        run,
        safe ? "allow" : permission,
        {
          action: id,
          about: action.effect === "write" ? yield* action.about(input) : action.title,
          input: JSON.stringify(input, null, 2),
          always: [id],
        },
        Effect.orDie(permissions.permit([offered], "allow")),
      )
      return yield* action.run(input).pipe(
        Effect.provideService(Caller, {
          ...at,
          ...{ item, depth },
          by: { type: "run", id: run, name: runnable.name },
        }),
        Effect.tap(() => settle(run, entry, { outcome: "done", problem: null })),
        Effect.tapError(({ reason }) => settle(run, entry, { outcome: "failed", problem: reason })),
      )
    })

  const say = (run: string) =>
    Effect.fnUntraced(function* (...texts: ReadonlyArray<string>) {
      const at = yield* Clock.currentTimeMillis
      yield* add(
        run,
        texts.map((text) => ({
          kind: "text",
          id: randomUUID(),
          at,
          text: cut(text, TEXT_KEPT),
        })),
      )
    })

  /** By its id, or as it is cited. */
  const find = Effect.fnUntraced(function* (id: string) {
    const run = byShort(yield* kept.get, id)
    return run ?? (yield* Failure.of("This run is not kept any more."))
  })

  const runClaude = Effect.fnUntraced(function* (
    run: string,
    asks: Job,
    job: Parameters<RunContext["claude"]>[0],
    variables: RunContext["variables"],
  ) {
    const offered = yield* Effect.forEach(asks.runnable.actions, hub.action)
    const { mode, model, turns } = yield* settings
    const use = (tool: string, input: unknown) => ({
      action: tool,
      about: words("usesClaude", { tool }),
      input: JSON.stringify(input, null, 2),
    })
    return yield* claude.run({
      folder: asks.at.folder,
      event: asks.event,
      item: asks.item,
      act: act(run, asks),
      prompt: promptOf({
        ...asks,
        variables,
        about:
          asks.item === null
            ? null
            : yield* stores.tell(asks.item).pipe(Effect.orElseSucceed(() => null)),
      }),
      outputs: job.outputs.length === 0 ? null : jsonSchemaOf(job.outputs, yield* data.named),
      started: Effect.fnUntraced(function* (auto) {
        autos.set(run, auto)
        if (mode !== "auto") return
        yield* auto.pipe(
          Effect.andThen(edit(run, (one) => ({ ...one, auto: true }))),
          Effect.catch(({ message }) =>
            edit(run, (one) => ({
              ...one,
              autoProblem: words("autoUnavailable", { reason: message }),
            })),
          ),
        )
      }),
      auto: mode === "auto",
      turns,
      rules,
      readOutside: Effect.map(settings, ({ readOutside }) => readOutside),
      instructions: job.instructions,
      model: job.model ?? (model === "default" ? null : model),
      tools: job.tools,
      actions: offered.map(offerOf),
      allow: Effect.fnUntraced(function* (tool, input, { rules: suggested, unchecked }) {
        const { allow } = yield* rules.get
        const known = suggested.length > 0 && suggested.every((rule) => allow.includes(rule))
        return yield* asked(
          run,
          known ? "allow" : "ask",
          {
            ...use(tool, input),
            ...(suggested.length === 0 ? {} : { always: suggested }),
            ...(unchecked ? { problem: words("unchecked") } : {}),
          },
          Effect.orDie(permissions.place(suggested, "allow")),
        ).pipe(
          // How it ends is not followed.
          Effect.tap((entry) => settle(run, entry, { outcome: "done", problem: null })),
          Effect.match({ onSuccess: () => true, onFailure: () => false }),
        )
      }),
      noted: Effect.fnUntraced(function* (tool, input, { outcome, why }) {
        const problem =
          outcome === "cut"
            ? words("cut")
            : why === null
              ? null
              : outcome === "refused"
                ? words("refusedByClaude", { reason: why })
                : literal(why)
        yield* add(run, [
          {
            ...{ kind: "action", id: randomUUID(), at: yield* Clock.currentTimeMillis },
            ...use(tool, input),
            ...{ outcome, problem },
          },
        ])
      }),
      say: say(run),
      spent: (cost) => spent(asks.by, cost),
    })
  })

  const execute = Effect.fnUntraced(function* (run: string, job: Job) {
    const { kind, runnable, at, item, event, inputs } = job
    const variables = yield* data.values
    const given = yield* kind.run(runnable.id, {
      ...{ digest: runnable.digest, folder: at.folder, workspace: at.workspace },
      ...{ item, event, inputs, variables },
      act: act(run, job),
      say: say(run),
      claude: (asked) => runClaude(run, job, asked, variables),
    })
    if (runnable.outputs.length === 0) return null
    const outputs = readValue(runnable.outputs, given ?? {}, yield* data.named)
    if (Result.isSuccess(outputs)) return outputs.success
    return yield* new Failure({
      reason: words("wrongOutputs", { reason: outputs.failure.message }),
    })
  })

  const record = Effect.fnUntraced(function* (
    { kind, runnable, by, event, item, inputs }: Asked,
    at: Station | null,
  ) {
    const startedAt = yield* Clock.currentTimeMillis
    const run: Run = {
      ...{ id: randomUUID(), kind: kind.id, runnable: runnable.id, name: runnable.name },
      ...{ by, event, inputs, startedAt, outputs: null },
      item:
        item === null
          ? null
          : { store: item.store, id: item.id, title: item.title, href: item.href },
      workspace: at?.workspace?.id ?? null,
      folder: at?.folder ?? "",
      branch: at?.branch ?? null,
      ...{ endedAt: null, status: "running", problem: null, entries: [] },
    }
    const { runsKept } = yield* settings
    yield* update((runs) => [
      run,
      ...runs.filter(({ status }, index) => status === "running" || index < runsKept - 1),
    ])
    return run.id
  })

  return {
    all: Effect.map(kept.get, (runs) => runs.map(summaryOf)),
    find,
    worksIn: (folder: string) =>
      Effect.map(kept.get, (runs) =>
        runs.some((run) => run.status === "running" && run.folder === folder),
      ),
    start: Effect.fn("runs.start")(function* (job: Job) {
      const id = yield* record(job, job.at)
      const outputs = yield* Deferred.make<Schema.Json, Failure>()
      yield* execute(id, job).pipe(
        Effect.tap((given) => edit(id, (run) => ({ ...run, outputs: given }))),
        Effect.onExit((exit) =>
          (Exit.isSuccess(exit)
            ? end(id, "done", null)
            : Cause.hasInterruptsOnly(exit.cause)
              ? end(id, "stopped", null)
              : end(id, "failed", Failure.reasonOf(exit.cause))
          ).pipe(
            // A tool works where its caller does, which goes on.
            Effect.andThen((job.depth ?? 0) === 0 ? leave(job.at) : Effect.void),
            Effect.ensuring(
              Deferred.done(
                outputs,
                Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
                  ? Exit.fail(Failure.of(`${job.runnable.name} was stopped.`))
                  : exit,
              ),
            ),
          ),
        ),
        Effect.ensuring(Effect.sync(() => void autos.delete(id))),
        // What starts it may end before it does.
        Effect.provideService(Caller, null),
        FiberMap.run(fibers, id),
      )
      return { id, outputs: Deferred.await(outputs) }
    }),
    /** Writes why one did not start. */
    refuse: Effect.fnUntraced(function* (asked: Asked, why: Text) {
      yield* end(yield* record(asked, null), "failed", why)
    }),
    stop: (id: string) => FiberMap.remove(fibers, id),
    answer: Effect.fnUntraced(function* (entry: string, answer: Answer) {
      const question = questions.get(entry)
      if (question === undefined) return yield* Failure.of("It does not wait for an answer.")
      // Mine alone from here: another answer meanwhile would say the contrary.
      questions.delete(entry)
      if (answer === "always") yield* question.always
      if (answer === "auto") {
        yield* (autos.get(question.run) ?? Failure.of("Only Claude Code has an auto mode.")).pipe(
          Effect.tapCause(() => Effect.sync(() => void questions.set(entry, question))),
        )
        yield* edit(question.run, (run) => ({ ...run, auto: true }))
      }
      yield* Deferred.succeed(question.answer, answer)
    }),
  }
})
export type Runs = Effect.Success<ReturnType<typeof makeRuns>>
