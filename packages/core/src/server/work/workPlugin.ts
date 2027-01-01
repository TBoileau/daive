import { Failure } from "@daive/sdk/plugin"
import { type Contracts, defineServerPlugin, ruleKindContract } from "@daive/sdk/server"
import type { ItemRef, WorkEntry } from "@daive/sdk/work"
import { Effect, type Schema } from "effect"
import { runHref } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { MODELS } from "../../shared/models.ts"
import { sessionHref } from "../../shared/sessions.ts"
import { READING } from "../../shared/toolRules.ts"
import { TOOL_GROUPS, TOOLS, ToolMessages } from "../../shared/tools.ts"
import { work } from "../../shared/work.ts"
import { type AutomationHub, offerOf } from "../automations/AutomationHub.ts"
import { Caller } from "../automations/Caller.ts"
import type { Permissions } from "../automations/makePermissions.ts"
import type { Runs } from "../automations/makeRuns.ts"
import { runnablesIn } from "../automations/runnablesIn.ts"
import type { Data } from "../data/makeData.ts"
import type { Sessions } from "../sessions/makeSessions.ts"
import type { Launcher } from "./makeLauncher.ts"
import type { Stores } from "./makeStores.ts"
import type { Workspaces } from "./Workspaces.ts"

/** What an agent does not have unless it is given: it reads the project without asking. */
const GIVEN_TOOLS = TOOL_GROUPS.flatMap((group) =>
  TOOLS[group]
    .filter((name) => !READING.includes(name))
    .map((name) => ({ name, title: ToolMessages.text(name), group: ToolMessages.text(group) })),
)

/** How much of what ran a page shows. */
const WORK_SHOWN = 50

/** What answers every page that shows a store, a workspace, or starts something. */
export const workPlugin = (parts: {
  readonly contracts: Contracts["Service"]
  readonly hub: AutomationHub["Service"]
  readonly permissions: Permissions
  readonly workspaces: Workspaces
  readonly stores: Stores
  readonly data: Data
  readonly launcher: Launcher
  readonly runs: Runs
  readonly sessions: Sessions
}) => {
  const { contracts, hub, permissions, workspaces, stores, data, launcher, runs, sessions } = parts
  /** What a store holds is not read by Claude where its plugin may never be read. */
  const mayRead = Effect.fnUntraced(function* (store: string, how: "list" | "read") {
    if ((yield* Caller) === null) return
    const [plugin] = store.split(".")
    const offered = yield* Effect.orElseSucceed(hub.action(`${plugin}.${how}`), () => null)
    if (offered !== null && (yield* permissions.of(offered)) === "deny") {
      return yield* new Failure({ reason: AutomationsMessages.text("neverAllowed") })
    }
  })
  return defineServerPlugin(work, () =>
    work.rpcs.toLayer({
      ListStores: () => stores.all,
      ListViews: () => stores.views,
      SaveView: ({ id, was, ...view }) => stores.saveView(id, was, view),
      RemoveView: ({ id }) => stores.removeView(id),
      ListWorkspaces: () =>
        Effect.gen(function* () {
          const kinds = yield* contracts.sources(ruleKindContract)
          return {
            workspaces: yield* workspaces.all,
            ruleKinds: kinds.map(({ matches: _, suggest: __, ...info }) => info),
          }
        }),
      ListRunnables: () =>
        Effect.gen(function* () {
          const all = yield* runnablesIn(contracts)
          return {
            kinds: all.map(({ kind: { id, name, icon } }) => ({ id, name, icon })),
            runnables: all.flatMap(({ kind, runnables }) =>
              runnables.map((one) => ({ ...one, kind: kind.id })),
            ),
          }
        }),
      ListAbilities: () =>
        Effect.map(hub.actions, (all) => ({
          actions: all.map((offered) => ({
            ...{ id: offered.id, title: offered.action.title, help: offered.action.help },
            ...{ effect: offered.action.effect, plugin: offered.from },
            input: offerOf(offered).input as Schema.Json,
          })),
          tools: GIVEN_TOOLS,
          models: MODELS,
        })),
      ListSchemas: () => data.named,
      PlanLaunch: ({ item, workspace }) => launcher.plan(item, workspace),
      Launch: (asked) => launcher.launch(asked),
      ListWork: ({ item, runnable }) =>
        Effect.gen(function* () {
          const isOn = (one: ItemRef | null) =>
            item === null || (one?.store === item.store && one.id === item.id)
          const ran = (yield* runs.all)
            .filter(
              (run) =>
                isOn(run.item) &&
                (runnable === null || (run.kind === runnable.kind && run.runnable === runnable.id)),
            )
            .map(
              ({ id, name, status, waits, startedAt, item: on, branch }): WorkEntry => ({
                ...{ href: runHref(id), title: name, at: startedAt, item: on, branch },
                state: status !== "running" ? status : waits ? "asksPermission" : "working",
              }),
            )
          const talked =
            runnable !== null ? [] : (yield* sessions.all).filter((one) => isOn(one.item))
          return [
            ...ran,
            ...talked.map(
              ({ id, title, state, lastAt, item: on, branch }): WorkEntry => ({
                ...{
                  href: sessionHref(id),
                  title: title || "Claude",
                  at: lastAt,
                  item: on,
                  branch,
                  state,
                },
              }),
            ),
          ]
            .toSorted((a, b) => b.at - a.at)
            .slice(0, WORK_SHOWN)
        }),
      AddWorkspace: ({ path }) => workspaces.add(path),
      ChangeWorkspace: ({ id, was, name, rules }) => workspaces.change(id, was, { name, rules }),
      TrustWorkspace: ({ id, trusted }) => workspaces.trust(id, trusted),
      RemoveWorkspace: ({ id }) => workspaces.remove(id),
      ListWorktrees: ({ id }) => workspaces.worktrees(id),
      RemoveWorktree: ({ id, path, force }) => workspaces.removeWorktree(id, path, force),
      ListFolders: ({ path }) => workspaces.folders(path),
      ListItems: ({ store, conditions, most }) =>
        Effect.andThen(mayRead(store, "list"), stores.items(store, conditions, most)),
      ReadItem: ({ store, id }) =>
        Effect.gen(function* () {
          yield* mayRead(store, "read")
          const { checkout: _, store: __, ...item } = yield* stores.find({ store, id })
          return { item, text: yield* stores.tell({ store, id }) }
        }),
    }),
  )
}
