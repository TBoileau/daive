import { Failure } from "@daive/sdk/plugin"
import { readValue } from "@daive/sdk/schema"
import {
  type Contracts,
  ruleKindContract,
  runnableContract,
  type WorkItem,
} from "@daive/sdk/server"
import {
  type ItemRef,
  type LaunchPlan,
  type LaunchTarget,
  placeIn,
  type Runnable,
  type RunPlace,
  ruleIsWhole,
  suggestedFilter,
  type Workspace,
  type WorkspaceRule,
} from "@daive/sdk/work"
import { Effect, Redacted, Result } from "effect"
import { runHref } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { sessionHref } from "../../shared/sessions.ts"
import type { AutomationHub } from "../automations/AutomationHub.ts"
import { Caller, type Station } from "../automations/Caller.ts"
import type { Permissions } from "../automations/makePermissions.ts"
import type { Runs } from "../automations/makeRuns.ts"
import { toolId } from "../automations/makeTools.ts"
import type { Data } from "../data/makeData.ts"
import type { Sessions } from "../sessions/makeSessions.ts"
import type { Stores } from "./makeStores.ts"
import { branchIn, type Workspaces } from "./Workspaces.ts"

/** What a person starts, and where: the rules of the workspaces say it, or they do. */
export const makeLauncher = (parts: {
  readonly contracts: Contracts["Service"]
  readonly hub: AutomationHub["Service"]
  readonly permissions: Permissions
  readonly stores: Stores
  readonly workspaces: Workspaces
  readonly data: Data
  readonly runs: Runs
  readonly sessions: Sessions
}) => {
  const { contracts, hub, permissions, stores, workspaces, data, runs, sessions } = parts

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

  const checkRule = Effect.fnUntraced(function* (rule: WorkspaceRule) {
    const kind =
      rule.type === "kind"
        ? (yield* contracts.sources(ruleKindContract)).find(({ id }) => id === rule.kind)
        : undefined
    if ((rule.type === "kind" && kind === undefined) || !ruleIsWhole(rule, kind)) {
      return yield* Failure.of("This rule is not finished.")
    }
  })

  /** Claude launches no tool I never let it call: it would be the same by another name. */
  const mayCall = Effect.fnUntraced(function* (tool: Runnable["tool"]) {
    if (tool === null) return
    const offered = yield* Effect.orElseSucceed(hub.action(toolId(tool.name)), () => null)
    if (offered !== null && (yield* permissions.of(offered)) === "deny") {
      return yield* new Failure({ reason: AutomationsMessages.text("neverAllowed") })
    }
  })

  return {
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
      const kind = (yield* contracts.sources(runnableContract)).find(({ id }) => id === target.kind)
      if (kind === undefined) return yield* Failure.of(`Nothing of the kind "${target.kind}" runs.`)
      const { runnables } = yield* kind.list
      const runnable = runnables.find(({ id }) => id === target.id)
      if (runnable === undefined) return yield* Failure.of(`There is no ${kind.id} "${target.id}".`)
      if (item !== null && !runnable.on.includes(item.store)) {
        return yield* Failure.of(`${runnable.name} does not work on this.`)
      }
      const caller = yield* Caller
      // Dave asks for it in my name, and is not me.
      if (caller !== null && runnable.neverAlone !== null) {
        return yield* new Failure({ reason: runnable.neverAlone })
      }
      if (caller !== null) yield* mayCall(runnable.tool)
      const inputs = readValue(runnable.inputs, target.inputs, yield* data.named)
      if (Result.isFailure(inputs)) return yield* inputs.failure
      const { id } = yield* runs.start({
        ...{ kind, runnable, item, event: null },
        by: caller?.by ?? { type: "me" },
        inputs: inputs.success,
        at: yield* enter(runnable.name),
      })
      return runHref(id)
    }),
  }
}
export type Launcher = ReturnType<typeof makeLauncher>
