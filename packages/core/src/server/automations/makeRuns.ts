import { randomUUID } from "node:crypto"
import { join } from "node:path"
import { literal, type Text } from "@daive/sdk/i18n"
import { Failure, type ValuesOf, type WaitingItem } from "@daive/sdk/plugin"
import { Changes, type Document, Documents, PluginContext, Waiting } from "@daive/sdk/server"
import { Cause, Clock, Deferred, Effect, Exit, FiberMap, Schema } from "effect"
import {
  type ActionEntry,
  type Answer,
  type Automation,
  type automations,
  type Happening,
  Run,
  type RunEntry,
  type RunSummary,
  runHref,
  waitingIn,
} from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { Permission } from "../../shared/permission.ts"
import type { ToolRules } from "../../shared/toolRules.ts"
import type { ClaudeCode } from "../claude/ClaudeCode.ts"
import type { AutomationHub, Offered } from "./AutomationHub.ts"
import { runScript } from "./runScript.ts"

const words = AutomationsMessages.text

/** How much of a run is kept: its end says more than its middle. */
const ENTRIES_KEPT = 500
const TEXT_KEPT = 4000

interface RunParts {
  readonly hub: AutomationHub["Service"]
  readonly claude: ClaudeCode["Service"]
  readonly permissionOf: (offered: Offered) => Effect.Effect<Permission>
  /** From now on, this action is done without asking me. */
  readonly alwaysAct: (action: string) => Effect.Effect<void>
  /** What I said of the tools of Claude Code. */
  readonly rules: Pick<Document<ToolRules>, "get" | "changes"> & {
    readonly allow: (rules: ReadonlyArray<string>) => Effect.Effect<void>
  }
  readonly settings: Effect.Effect<ValuesOf<typeof automations.settings>>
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
  const { id, automation, kind, name, event, startedAt, status } = run
  return {
    ...{ id, automation, kind, name, startedAt, status },
    event: event?.title ?? null,
    waits: waitingIn(run).length > 0,
  }
}

/** The runs of the agents and the scripts: what each one does, and what it asks me. */
export const makeRuns = Effect.fn("makeRuns")(function* ({
  hub,
  claude,
  permissionOf,
  alwaysAct,
  rules,
  settings,
}: RunParts) {
  const { projectFolder } = yield* PluginContext
  const changes = yield* Changes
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
      yield* changes.publish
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

  const act = (run: string, { actions, file }: Automation) =>
    Effect.fnUntraced(function* (id: string, given: unknown, judged = false) {
      if (!actions.includes(id)) return yield* Failure.of(`${file} does not list "${id}".`)
      const offered = yield* hub.action(id)
      const { action } = offered
      const input = yield* Schema.decodeUnknownEffect(action.input)(given).pipe(
        Effect.mapError(({ message }) => Failure.of(`The input of ${id}: ${message}`)),
      )
      const permission = yield* permissionOf(offered)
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
        alwaysAct(id),
      )
      return yield* action.run(input).pipe(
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
          text: text.length > TEXT_KEPT ? `${text.slice(0, TEXT_KEPT)}…` : text,
        })),
      )
    })

  const find = Effect.fnUntraced(function* (id: string) {
    const run = (yield* kept.get).find((one) => one.id === id)
    return run ?? (yield* Failure.of("This run is not kept any more."))
  })

  const execute = Effect.fnUntraced(function* (
    run: string,
    automation: Automation,
    event: Happening | null,
  ) {
    const shared = { projectFolder, event, act: act(run, automation) }
    if (automation.kind === "script") {
      const file = join(projectFolder, automation.file)
      return yield* runScript({ ...shared, file, log: say(run) })
    }
    const offered = yield* Effect.forEach(automation.actions, hub.action)
    const { mode, model, turns } = yield* settings
    const use = (tool: string, input: unknown) => ({
      action: tool,
      about: words("usesClaude", { tool }),
      input: JSON.stringify(input, null, 2),
    })
    yield* claude.run({
      ...shared,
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
      instructions: automation.source,
      model: automation.model ?? (model === "default" ? null : model),
      tools: automation.tools,
      actions: offered.map(({ id, action: { help, input } }) => {
        const { schema, definitions } = Schema.toJsonSchemaDocument(input)
        return { id, help, input: { ...schema, $defs: definitions } }
      }),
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
          rules.allow(suggested),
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
    })
  })

  const record = Effect.fnUntraced(function* (
    { id: automation, kind, name }: Automation,
    event: Happening | null,
  ) {
    const startedAt = yield* Clock.currentTimeMillis
    const run: Run = {
      ...{ id: randomUUID(), automation, kind, name, event, startedAt },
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
    start: Effect.fn("runs.start")(function* (automation: Automation, event: Happening | null) {
      const id = yield* record(automation, event)
      yield* execute(id, automation, event).pipe(
        Effect.onExit((exit) =>
          Exit.isSuccess(exit)
            ? end(id, "done", null)
            : Cause.hasInterruptsOnly(exit.cause)
              ? end(id, "stopped", null)
              : end(id, "failed", Failure.reasonOf(exit.cause)),
        ),
        Effect.ensuring(Effect.sync(() => void autos.delete(id))),
        FiberMap.run(fibers, id),
      )
      return id
    }),
    /** Writes why one did not start. */
    refuse: Effect.fnUntraced(function* (automation: Automation, event: Happening, why: Text) {
      yield* end(yield* record(automation, event), "failed", why)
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
