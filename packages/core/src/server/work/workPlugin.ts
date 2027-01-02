import { Failure } from "@daive/sdk/plugin"
import { type Contracts, defineServerPlugin, ruleKindContract } from "@daive/sdk/server"
import type { GivenBySpace, ItemRef, WorkEntry } from "@daive/sdk/work"
import { Effect, type Schema } from "effect"
import { runHref, stateOf } from "../../shared/automations.ts"
import { MODELS } from "../../shared/models.ts"
import { sessionHref } from "../../shared/sessions.ts"
import { READING } from "../../shared/toolRules.ts"
import { TOOL_GROUPS, TOOLS, ToolMessages } from "../../shared/tools.ts"
import { work } from "../../shared/work.ts"
import { type AutomationHub, offerOf, readInput } from "../automations/AutomationHub.ts"
import type { Runs } from "../automations/makeRuns.ts"
import { runnablesIn } from "../automations/runnablesIn.ts"
import type { Data } from "../data/makeData.ts"
import type { Sessions } from "../sessions/makeSessions.ts"
import type { Home } from "./makeHome.ts"
import type { Launcher } from "./makeLauncher.ts"
import type { References } from "./makeReferences.ts"
import type { Stores } from "./makeStores.ts"
import type { Templates } from "./makeTemplates.ts"
import type { MayRead } from "./mayRead.ts"
import type { Workspaces } from "./Workspaces.ts"

/** What an agent does not have unless it is given: it reads the project without asking. */
const GIVEN_TOOLS = TOOL_GROUPS.flatMap((group) =>
  TOOLS[group]
    .filter((name) => !READING.includes(name))
    .map((name) => ({ name, title: ToolMessages.text(name), group: ToolMessages.text(group) })),
)

/** How much of what ran a page shows. */
const WORK_SHOWN = 50

/** An action a page has a button for, and what it is asked, once both are right. */
const changing = Effect.fnUntraced(function* (
  hub: AutomationHub["Service"],
  id: string,
  input: Schema.Json,
) {
  const { action, launch } = yield* hub.action(id)
  if (action.effect === "read") return yield* Failure.of(`"${id}" changes nothing.`)
  return { action, launch, input: yield* readInput(id, action.input)(input) }
})

/** What answers every page that shows a store, a workspace, or starts something. */
export const workPlugin = (parts: {
  readonly contracts: Contracts["Service"]
  readonly hub: AutomationHub["Service"]
  readonly mayRead: MayRead
  readonly workspaces: Workspaces
  readonly stores: Stores
  readonly references: References
  readonly templates: Templates
  readonly home: Home
  readonly data: Data
  readonly launcher: Launcher
  readonly runs: Runs
  readonly sessions: Sessions
  /** What each space gives to what it shows. */
  readonly given: Effect.Effect<ReadonlyArray<GivenBySpace>>
}) => {
  const {
    contracts,
    hub,
    mayRead,
    workspaces,
    stores,
    references,
    templates,
    home,
    data,
    launcher,
    runs,
    sessions,
    given,
  } = parts
  return defineServerPlugin(work, () =>
    work.rpcs.toLayer({
      ListStores: () => stores.all,
      ListViews: () => stores.views,
      ListTemplates: () => templates.all,
      CheckTemplate: ({ template, inputs }) =>
        Effect.map(templates.check(template, inputs), (checked) => checked.inputs),
      ReplaceTemplate: ({ template, by }) => templates.replace(template, by),
      ReadHome: () => home.read,
      PlaceOnHome: ({ template, inputs, at }) => home.place(template, inputs, at ?? null),
      ChangeOnHome: ({ id, inputs }) => home.setInputs(id, inputs),
      ArrangeHome: ({ places }) => home.arrange(places),
      TakeOffHome: ({ id }) => home.takeOff(id),
      PutBackOnHome: ({ id }) => home.putBack(id),
      ResetHome: () => home.reset,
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
      ListReferenceKinds: () => references.kinds,
      SearchReferences: ({ prefix, typed }) => references.search(prefix, typed),
      ReadReference: ({ prefix, id }) => references.read(prefix, id),
      ResolveReferences: ({ references: asked }) => references.resolve(asked),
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
              ({ id, name, startedAt, item: on, branch, ...run }): WorkEntry => ({
                ...{ href: runHref(id), title: name, at: startedAt, item: on, branch },
                state: stateOf(run),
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
      ListItems: ({ store, view, conditions, most }) =>
        Effect.andThen(mayRead(store, "list"), stores.items(store, conditions, most, view)),
      GatherItems: ({ reads }) =>
        Effect.andThen(
          Effect.forEach(reads, ({ store }) => mayRead(store, "list"), { discard: true }),
          stores.gather(reads),
        ),
      ListGiven: () => given,
      SayAction: Effect.fnUntraced(function* ({ id, input: asked }) {
        const { action, input } = yield* changing(hub, id, asked)
        return { title: action.title, about: yield* action.about(input) }
      }),
      DoAction: Effect.fnUntraced(function* ({ id, input: asked }) {
        const { action, launch, input } = yield* changing(hub, id, asked)
        yield* (launch ?? action.run)(input)
        return { started: launch !== undefined }
      }),
      ReadItem: ({ store, id }) =>
        Effect.gen(function* () {
          yield* mayRead(store, "read")
          const { checkout: _, store: __, ...item } = yield* stores.find({ store, id })
          return { item, text: yield* stores.tell({ store, id }) }
        }),
    }),
  )
}
