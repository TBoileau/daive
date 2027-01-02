import { isLiteral } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { readValue } from "@daive/sdk/schema"
import { type Contracts, ruleKindContract, type WorkItem } from "@daive/sdk/server"
import {
  type ItemRef,
  type LaunchPlan,
  type LaunchTarget,
  placeIn,
  type RunPlace,
  ruleIsWhole,
  suggestedFilter,
  type Workspace,
  type WorkspaceRule,
} from "@daive/sdk/work"
import { Effect, Option, Redacted, Result, type Schema } from "effect"
import { type Run, runHref } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { sessionHref, type Told } from "../../shared/sessions.ts"
import { Caller, type Station } from "../automations/Caller.ts"
import type { Permissions } from "../automations/makePermissions.ts"
import type { Job, Runs } from "../automations/makeRuns.ts"
import { startsOf } from "../automations/makeTools.ts"
import { runnableAt } from "../automations/runnablesIn.ts"
import { cut } from "../cut.ts"
import type { Data } from "../data/makeData.ts"
import type { Sessions } from "../sessions/makeSessions.ts"
import { shortOf } from "../shortOf.ts"
import type { Stores } from "./makeStores.ts"
import { branchIn, type Workspaces } from "./Workspaces.ts"

/** How much of what a run gave is told: the rest is read with its reference. */
const TOLD = 20_000

/** What a run gave, for the session that started it. */
const resultOf = ({ id, name, status, outputs, problem, entries }: Run): Told => {
  const said = entries.findLast(({ kind }) => kind === "text")
  const text = JSON.stringify(
    {
      outputs,
      ...(problem === null ? {} : { problem: isLiteral(problem) ? problem.literal : problem }),
      ...(said?.kind === "text" ? { said: said.text } : {}),
    },
    null,
    2,
  )
  return {
    from: { type: "run", id: shortOf(id), name },
    ended: status === "running" ? "stopped" : status,
    text: cut(text, TOLD),
  }
}

/** What a person starts, and where: the rules of the workspaces say it, or they do. */
export const makeLauncher = (parts: {
  readonly contracts: Contracts["Service"]
  readonly permissions: Permissions
  readonly stores: Stores
  readonly workspaces: Workspaces
  readonly data: Data
  readonly runs: Runs
  readonly sessions: Sessions
}) => {
  const { contracts, permissions, stores, workspaces, data, runs, sessions } = parts

  /** The rule that would find this workspace the next time. */
  const suggest = Effect.fnUntraced(function* (
    item: WorkItem,
    workspace: Workspace,
  ): Effect.fn.Return<WorkspaceRule | null, Failure> {
    for (const kind of yield* contracts.sources(ruleKindContract)) {
      if (kind.store !== item.store) continue
      const values = kind.suggest(item, workspace)
      if (values !== null) {
        // A rule holds no secret, and what has no value is not in it.
        const held = Object.entries(values).flatMap(([name, value]) =>
          value === null || Redacted.isRedacted(value) ? [] : [[name, value] as const],
        )
        return {
          ...{ type: "kind" as const, store: item.store, kind: kind.id },
          values: Object.fromEntries(held),
        }
      }
    }
    return suggestedFilter(yield* stores.info(item.store), item)
  })

  const plan = Effect.fn("launcher.plan")(function* (
    ref: ItemRef | null,
    picked: string | null,
  ): Effect.fn.Return<LaunchPlan, Failure> {
    const item = ref === null ? null : yield* stores.find(ref)
    const found = item === null ? null : yield* workspaces.of(item)
    const workspace = picked === null ? (found?.workspace ?? null) : yield* workspaces.find(picked)
    const isFound = workspace !== null && found?.workspace.id === workspace.id
    const branch = workspace === null ? null : branchIn(workspace, item)
    const wanted = ref === null ? "folder" : (yield* stores.info(ref.store)).place
    return {
      workspace: workspace?.id ?? null,
      because: isFound ? found.because : null,
      place: workspace === null ? wanted : placeIn(wanted, workspace, branch),
      branch,
      suggested:
        isFound || item === null || workspace === null ? null : yield* suggest(item, workspace),
    }
  })

  /** Where a session on it works, when something says it. */
  const placed = Effect.fnUntraced(function* (item: ItemRef | null, picked: string | null) {
    const { workspace, place } = yield* plan(item, picked)
    return workspace === null
      ? yield* Failure.of(
          "No rule says in which workspace it is worked on: give one as `workspace`, or ask the person.",
        )
      : { workspace, place }
  })

  const checkRule = Effect.fnUntraced(function* (rule: WorkspaceRule) {
    const kind =
      rule.type === "kind"
        ? (yield* contracts.sources(ruleKindContract)).find(({ id }) => id === rule.kind)
        : undefined
    if ((rule.type === "kind" && kind === undefined) || !ruleIsWhole(rule, kind)) {
      return yield* Failure.of("This rule is not finished.")
    }
  })

  /** What is asked, once it may start. */
  const check = Effect.fnUntraced(function* (asked: {
    readonly kind: string
    readonly id: string
    readonly inputs: Readonly<Record<string, Schema.Json>>
    readonly item: WorkItem | null
    /** The mark of what was allowed: nothing else starts in its place. */
    readonly digest?: string | undefined
  }) {
    const { item } = asked
    const { kind, runnable } = yield* runnableAt(contracts, asked.kind, asked.id)
    if ("digest" in asked && asked.digest !== runnable.digest) {
      return yield* Failure.of(`${runnable.name} changed since it was allowed: ask for it again.`)
    }
    if (item !== null && !runnable.on.includes(item.store)) {
      return yield* Failure.of(`${runnable.name} does not work on this.`)
    }
    const caller = yield* Caller
    // Dave asks for it in my name, and is not me.
    if (caller !== null && runnable.neverAlone !== null) {
      return yield* new Failure({ reason: runnable.neverAlone })
    }
    // What I never let it call as a tool is the same by another way.
    if (caller !== null && (yield* permissions.isNever(startsOf(kind.id, runnable.id)))) {
      return yield* new Failure({ reason: AutomationsMessages.text("neverAllowed") })
    }
    const inputs = readValue(runnable.inputs, asked.inputs, yield* data.named)
    if (Result.isFailure(inputs)) return yield* inputs.failure
    return { kind, runnable, inputs: inputs.success }
  })

  /** Starts it. A session that did goes on when it ends. */
  const begin = Effect.fnUntraced(function* (job: Omit<Job, "by" | "event">) {
    const caller = yield* Caller
    const { id, outputs } = yield* runs.start({
      ...{ ...job, event: null },
      by: caller?.by ?? { type: "me" },
    })
    if (caller?.by.type === "session") {
      yield* sessions.follow(
        caller.by.id,
        id,
        Effect.exit(outputs).pipe(Effect.andThen(runs.find(id)), Effect.map(resultOf)),
      )
    }
    return id
  })

  return {
    /** Tells the sessions what became of the runs they waited for, when Daive stopped meanwhile. */
    catchUp: Effect.flatMap(sessions.awaited, (all) =>
      Effect.forEach(
        all,
        // One that is not kept any more has nothing to tell.
        ({ session, run }) =>
          Effect.option(Effect.map(runs.find(run), resultOf)).pipe(
            Effect.flatMap((told) => sessions.missed(session, run, Option.getOrNull(told))),
          ),
        { discard: true },
      ),
    ),
    plan,
    launch: Effect.fn("launcher.launch")(function* (asked: {
      readonly target: LaunchTarget
      readonly item: ItemRef | null
      readonly workspace: string | null
      readonly place: RunPlace
      readonly rule: WorkspaceRule | null
    }) {
      const { target, place, rule } = asked
      const item = asked.item === null ? null : yield* stores.find(asked.item)
      const workspace = asked.workspace === null ? null : yield* workspaces.find(asked.workspace)
      const enter = (name: string) =>
        Effect.gen(function* () {
          if (rule !== null) yield* checkRule(rule)
          const at = yield* workspaces.enter(workspace, place, { name, item })
          if (rule !== null && workspace !== null) yield* workspaces.addRule(workspace.id, rule)
          return at
        }) satisfies Effect.Effect<Station, Failure>

      if (target.type === "session") {
        const id = yield* sessions.start({
          ...{ item, prompt: target.prompt },
          at: yield* enter(target.prompt ?? "session"),
        })
        return sessionHref(id)
      }
      const ready = yield* check({ ...target, item })
      return runHref(
        yield* begin({ ...ready, item, at: yield* enter(ready.runnable.name), depth: 0 }),
      )
    }),
    /** Fails when nothing says where a session on `item` would work: before I am asked for it. */
    placeFor: (item: ItemRef | null, workspace: string | null) =>
      Effect.asVoid(placed(item, workspace)),
    /** Starts a session for the orchestrator of a space: each where the rules say of its item. */
    startFor: Effect.fn("launcher.startFor")(function* (asked: {
      readonly item: ItemRef | null
      readonly workspace: string | null
      readonly prompt: string
    }) {
      const item = asked.item === null ? null : yield* stores.find(asked.item)
      const { workspace, place } = yield* placed(asked.item, asked.workspace)
      const at = yield* workspaces.enter(yield* workspaces.find(workspace), place, {
        ...{ name: asked.prompt, item },
      })
      return yield* sessions.start({ item, prompt: asked.prompt, at })
    }),
    /**
     * Starts what a session asks for, where that session works: on an item, a session in no
     * workspace has it where the rules say. Gives the id of the run.
     */
    launchFor: Effect.fn("launcher.launchFor")(function* (asked: {
      readonly kind: string
      readonly id: string
      readonly inputs: Readonly<Record<string, Schema.Json>>
      readonly item: ItemRef | null
      readonly digest: string | undefined
    }) {
      const caller = yield* Caller
      if (caller === null) return yield* Failure.of("No session asks for it.")
      const item = asked.item === null ? null : yield* stores.find(asked.item)
      const ready = yield* check({ ...asked, item })
      const ruled =
        asked.item === null || caller.workspace !== null ? null : yield* plan(asked.item, null)
      const { name } = ready.runnable
      return yield* ruled?.workspace == null
        ? begin({ ...ready, item, at: caller, depth: caller.depth + 1 })
        : begin({
            ...{ ...ready, item, depth: 0 },
            at: yield* workspaces.enter(yield* workspaces.find(ruled.workspace), ruled.place, {
              ...{ name, item },
            }),
          })
    }),
  }
}
export type Launcher = ReturnType<typeof makeLauncher>
