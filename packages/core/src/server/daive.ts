import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { DaiveConfig } from "@daive/sdk/config"
import { type Failure, RPC_PATH, type SettingsSpec } from "@daive/sdk/plugin"
import {
  ClaudeFolders,
  Contracts,
  type PluginApp,
  runnableContract,
  Settings,
  type StartedPlugin,
  storeContract,
  templateContract,
  type Vault,
} from "@daive/sdk/server"
import { RUNS, type View, WORK } from "@daive/sdk/work"
import { Effect, Layer, Stream } from "effect"
import { FetchHttpClient, HttpServerRequest, HttpServerResponse } from "effect/http"
import { RpcSerialization } from "effect/rpc"
import { automations } from "../shared/automations.ts"
import { core } from "../shared/core.ts"
import { data } from "../shared/data.ts"
import { HOME } from "../shared/home.ts"
import { sessions } from "../shared/sessions.ts"
import { spaces } from "../shared/spaces.ts"
import { work } from "../shared/work.ts"
import { AutomationHub } from "./automations/AutomationHub.ts"
import { automationsPlugin } from "./automations/automationsPlugin.ts"
import { makeEvents } from "./automations/makeEvents.ts"
import { makeHooks } from "./automations/makeHooks.ts"
import { makePermissions } from "./automations/makePermissions.ts"
import { makeRunner } from "./automations/makeRunner.ts"
import { makeRuns } from "./automations/makeRuns.ts"
import { makeTools } from "./automations/makeTools.ts"
import { ChangeHub } from "./ChangeHub.ts"
import { AgentSdk } from "./claude/AgentSdk.ts"
import { ClaudeCode } from "./claude/ClaudeCode.ts"
import { ClaudeSettings } from "./claude/ClaudeSettings.ts"
import { keptQuotas } from "./claude/keptQuotas.ts"
import { corePlugin } from "./corePlugin.ts"
import { dataPlugin } from "./data/dataPlugin.ts"
import { makeData } from "./data/makeData.ts"
import { isLocal } from "./LocalOnly.ts"
import { CONFIG_FILE, loadConfig } from "./loadConfig.ts"
import {
  type Folders,
  hostPlugins,
  openPlugin,
  ownerOf,
  ownFolderOf,
  type PluginPlace,
} from "./Plugins.ts"
import { ProjectFolder } from "./ProjectFolder.ts"
import { daveTools } from "./sessions/daveTools.ts"
import { makeSessions } from "./sessions/makeSessions.ts"
import { sessionsPlugin } from "./sessions/sessionsPlugin.ts"
import { sessionTools } from "./sessions/sessionTools.ts"
import { SettingsStore } from "./settings/SettingsStore.ts"
import { makeOrchestrators } from "./spaces/makeOrchestrators.ts"
import { makeSpaces } from "./spaces/makeSpaces.ts"
import type { SpaceSide } from "./spaces/SpaceSide.ts"
import { spacesPlugin } from "./spaces/spacesPlugin.ts"
import { spaceTools } from "./spaces/spaceTools.ts"
import { type NodeUpgrade, upgradeHandler } from "./upgradeHandler.ts"
import { WaitingList } from "./WaitingList.ts"
import { serveWeb } from "./web.ts"
import { type NodeHandler, webHandler } from "./webHandler.ts"
import { coreReferences } from "./work/coreReferences.ts"
import { makeHome } from "./work/makeHome.ts"
import { makeLauncher } from "./work/makeLauncher.ts"
import { makeReferences } from "./work/makeReferences.ts"
import { makeStores } from "./work/makeStores.ts"
import { makeTemplates } from "./work/makeTemplates.ts"
import { makeMayRead } from "./work/mayRead.ts"
import { makeWorkspaces } from "./work/Workspaces.ts"
import { workPlugin } from "./work/workPlugin.ts"

/** Hands each request to the plugin its address names: `/api/rpc/issues`. */
const route = (appOf: (plugin: string) => PluginApp | null | undefined): PluginApp =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const app = appOf(request.url.slice(`${RPC_PATH}/`.length).replace(/\/?([?#].*)?$/, ""))
    return yield* request.url.startsWith(`${RPC_PATH}/`) && app != null
      ? app
      : Effect.succeed(HttpServerResponse.text("Not found", { status: 404 }))
  })

const guardedUpgrade =
  (handler: NodeUpgrade): NodeUpgrade =>
  (request, socket, head) => {
    // A browser always says who opens one, and no rule of its own keeps other pages out.
    if (request.headers.origin !== undefined && isLocal(request, request.socket.localPort ?? 0)) {
      return handler(request, socket, head)
    }
    socket.end("HTTP/1.1 403 Forbidden\r\n\r\n")
  }

const guarded =
  (handler: NodeHandler): NodeHandler =>
  (request, response) => {
    if (isLocal(request, request.socket.localPort ?? 0)) return handler(request, response)
    response.writeHead(403).end("Forbidden")
  }

export interface DaiveOptions extends Folders {
  /** Where Claude Code keeps my settings: Settings writes there. */
  readonly claudeFolder: string
  /** Where the secrets are. Asked for, so that no test writes in the keychain of someone. */
  readonly vault: Layer.Layer<Vault>
  readonly port?: number
  /** Another Claude Code than the one of this computer: a simulated one, for a demo or a test. */
  readonly claude?: Layer.Layer<ClaudeCode>
}

const serve = Effect.fn("serve")(function* (options: DaiveOptions) {
  const { projectFolder } = options
  const { config, problem } = yield* loadConfig(projectFolder).pipe(
    Effect.map((config: DaiveConfig) => ({ config, problem: null })),
    Effect.catchTag("Failure", (failure) =>
      Effect.logError(`${CONFIG_FILE} is not used`, failure).pipe(
        Effect.as({ config: {} as DaiveConfig, problem: failure.reason }),
      ),
    ),
  )
  const hub = yield* ChangeHub
  const automationHub = yield* AutomationHub
  const contracts = yield* Contracts
  const claude = yield* ClaudeCode
  const ownFolder = ownFolderOf(options)
  const mine: PluginPlace = {
    projectFolder,
    // Out of the project, which others write: what may run alone here is mine to say.
    stateFolder: ownFolder,
    owner: ownerOf(options),
    claudeFolders: ClaudeFolders.of({
      mine: options.claudeFolder,
      // Made below, by one of the parts that are given this.
      workspaces: Effect.suspend(() => workspaces.all).pipe(
        Effect.map((all) => all.filter(({ available }) => available)),
      ),
    }),
    options: {},
    fixed: {},
  }

  // The parts of the core, from what is used to what uses it.
  const dataPart = yield* openPlugin(data, mine)
  const workPart = yield* openPlugin(work, mine)
  const automationsPart = yield* openPlugin(automations, mine)
  const sessionsPart = yield* openPlugin(sessions, mine)
  const spacesPart = yield* openPlugin(spaces, mine)
  const settingsOf = <S extends SettingsSpec>(plugin: { readonly settings: S }) =>
    Settings.use((settings) => Effect.succeed(settings.of(plugin).get))

  const keptData = yield* dataPart.with(makeData())
  const stores = yield* workPart.with(
    makeStores(contracts, {
      // Made below: they hold what is in the stores.
      all: Effect.suspend((): Effect.Effect<ReadonlyArray<View>> => allSpaces.views.all),
      find: (space, store) =>
        Effect.suspend((): Effect.Effect<View, Failure> => allSpaces.views.find(space, store)),
    }),
  )
  const workspaces = yield* workPart.with(
    makeWorkspaces({
      ...{ projectFolder, contracts },
      scratchFolder: join(ownFolder, "scratch"),
      settings: yield* workPart.with(settingsOf(work)),
    }),
  )
  const permissions = yield* automationsPart.with(makePermissions())
  const automationsSettings = yield* automationsPart.with(settingsOf(automations))
  const runs = yield* automationsPart.with(
    makeRuns({
      ...{ hub: automationHub, claude, permissions, data: keptData, stores },
      settings: automationsSettings,
      publish: hub.publish(RUNS),
      // Made below, by what follows the spaces.
      spent: (by, cost): Effect.Effect<void> =>
        Effect.flatMap(orchestrators.spaceOfRun({ by }), (space) => spaceSide.spent(space, cost)),
      leave: workspaces.leave,
    }),
  )
  const runner = makeRunner({ contracts, runs, data: keptData, workspaces })
  yield* automationHub.runWith(runner.service)
  yield* automationHub.also(makeTools({ contracts, runs, runner, data: keptData }))
  const quotas = yield* keptQuotas(claude)
  const mayRead = makeMayRead(automationHub, permissions)
  const references = yield* workPart.with(makeReferences({ contracts, data: keptData, mayRead }))
  const allSessions = yield* sessionsPart.with(
    makeSessions({
      ...{ projectFolder, claude, hub: automationHub, permissions, stores, workspaces },
      settings: yield* sessionsPart.with(settingsOf(sessions)),
      readOutside: Effect.map(automationsSettings, ({ readOutside }) => readOutside),
      ...{ quotas, remember: references.remember },
      tools: Effect.sync(() => tools),
      spaces: Effect.sync(() => spaceSide),
      worksIn: runs.worksIn,
      daveTools: Effect.sync(() => daveTools(running())),
    }),
  )
  const events = yield* automationsPart.with(
    makeEvents({ hub: automationHub, stores, data: keptData }),
  )
  // Before the plugins: it hears all they say.
  const hooks = yield* automationsPart.with(
    makeHooks({
      ...{ hub: automationHub, contracts, events, runs, stores, workspaces },
      data: keptData,
      settings: automationsSettings,
    }),
  )
  const launcher = makeLauncher({
    ...{ contracts, hub: automationHub, permissions, stores, workspaces, runs },
    data: keptData,
    sessions: allSessions,
  })

  // What is served comes after the files that say it: the pages ask again once it is there.
  const served = <Source>(changes: Stream.Stream<Source>) =>
    Stream.drop(changes, 1).pipe(
      Stream.runForEach(() => hub.publish(WORK)),
      Effect.forkScoped,
    )
  yield* served(contracts.changes(storeContract))
  yield* served(contracts.changes(runnableContract))
  yield* served(contracts.changes(templateContract))

  const templates = yield* workPart.with(
    makeTemplates({
      ...{ contracts, stores, references },
      plugins: () => [
        ...[core, work, automations, data, sessions, spaces],
        ...plugins
          .all()
          .flatMap(({ entry, on, problem }) => (on && problem === null ? [entry.plugin] : [])),
      ],
      publish: hub.publish(WORK),
    }),
  )
  const home = yield* workPart.with(makeHome({ templates, publish: hub.publish(HOME) }))
  const tools = sessionTools({
    ...{ contracts, references, launcher, runs, templates },
    sessions: allSessions,
  })

  const allSpaces = yield* spacesPart.with(makeSpaces({ contracts, stores, templates }))
  const waitingList = yield* WaitingList
  // Before the plugins: it hears all they say.
  const orchestrators = yield* spacesPart.with(
    makeOrchestrators({
      ...{ spaces: allSpaces, sessions: allSessions, runs, stores, contracts },
      ...{ hub: automationHub, waitingList, quotas },
    }),
  )
  const spaceSide: SpaceSide = {
    ...orchestrators.side,
    ...spaceTools({
      ...{ spaces: allSpaces, orchestrators, launcher, references, templates },
      sessions: allSessions,
    }),
  }
  yield* spacesPart.with(orchestrators.follow(hub.changes))
  yield* launcher.catchUp

  // Before the plugins: a prefix is of the first that takes it, and these are of Daive.
  yield* coreReferences({
    ...{ sessions: allSessions, runs, workspaces, hooks, events, data: keptData, stores, mayRead },
    spaces: allSpaces,
  })

  const plugins = yield* hostPlugins(
    [...(config.plugins ?? []), ...(config.connectors ?? [])],
    options,
    mine.claudeFolders,
  )
  const corePart = yield* openPlugin(core, {
    ...mine,
    stateFolder: options.homeFolder,
    owner: "me",
  })
  const ownPlugins = [
    {
      plugin: core,
      started: yield* corePart.start(
        corePlugin({
          ...{ hub, quotas, plugins },
          settings: yield* SettingsStore,
          waiting: waitingList,
          claudeSettings: yield* ClaudeSettings,
          project: basename(projectFolder),
          configProblem: problem,
        }),
      ),
    },
    {
      plugin: work,
      started: yield* workPart.start(
        workPlugin({
          ...{ contracts, hub: automationHub, mayRead, workspaces },
          ...{ stores, references, launcher, runs },
          ...{ templates, home, data: keptData, sessions: allSessions },
          given: allSpaces.given,
        }),
      ),
    },
    {
      plugin: automations,
      started: yield* automationsPart.start(
        automationsPlugin({
          ...{ hub: automationHub, permissions, runs, events, hooks },
          also: tools.permissions,
        }),
      ),
    },
    { plugin: data, started: yield* dataPart.start(dataPlugin(keptData)) },
    { plugin: sessions, started: yield* sessionsPart.start(sessionsPlugin(allSessions)) },
    {
      plugin: spaces,
      started: yield* spacesPart.start(spacesPlugin(allSpaces, orchestrators)),
    },
  ]
  const running = (): ReadonlyArray<{ readonly id: string; readonly started: StartedPlugin }> => [
    ...ownPlugins.map(({ plugin: { id }, started }) => ({ id, started })),
    ...plugins
      .all()
      .flatMap(({ entry, started }) =>
        started === null ? [] : [{ id: entry.plugin.id, started }],
      ),
  ]
  // All that answers is there: what was not told when Daive stopped is told now.
  yield* orchestrators.catchUp
  const startedOf = (id: string) => running().find((one) => one.id === id)?.started
  return yield* serveWeb({
    port: options.port ?? 8100,
    handler: guarded(webHandler(route((id) => startedOf(id)?.app))),
    upgrade: guardedUpgrade(yield* upgradeHandler(route((id) => startedOf(id)?.socket))),
    modules: () =>
      plugins.all().flatMap(({ entry, on, problem }) =>
        entry.web === undefined
          ? []
          : [
              {
                id: entry.plugin.id,
                file: fileURLToPath(entry.web),
                runs: on && problem === null,
              },
            ],
      ),
  })
})

/** What every plugin shares. */
const Shared = Layer.mergeAll(
  Layer.mergeAll(SettingsStore.layer, WaitingList.layer).pipe(Layer.provideMerge(ChangeHub.layer)),
  Contracts.layer,
  AutomationHub.layer,
  FetchHttpClient.layer,
  RpcSerialization.layerNdjson,
)

/**
 * Daive for one project: its plugins, what they answer and the page that shows them. It stops
 * with the scope.
 */
export const startDaive = Effect.fn("startDaive")(function* (options: DaiveOptions) {
  const shared = yield* Layer.build(
    Layer.mergeAll(
      Shared,
      options.vault,
      ProjectFolder.layer(options.projectFolder),
      options.claude ?? AgentSdk,
      ClaudeSettings.layer(options.claudeFolder),
    ),
  )
  return yield* Effect.provide(serve(options), shared)
})
