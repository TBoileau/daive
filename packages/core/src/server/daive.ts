import { join } from "node:path"
import { fileURLToPath } from "node:url"
import type { DaiveConfig } from "@daive/sdk/config"
import { RPC_PATH } from "@daive/sdk/plugin"
import { Contracts, type PluginApp } from "@daive/sdk/server"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpServerRequest, HttpServerResponse } from "effect/http"
import { RpcSerialization } from "effect/rpc"
import { automations } from "../shared/automations.ts"
import { core } from "../shared/core.ts"
import { AutomationHub } from "./automations/AutomationHub.ts"
import { automationsPlugin } from "./automations/automationsPlugin.ts"
import { makeReadAutomations } from "./automations/readAutomations.ts"
import { ChangeHub } from "./ChangeHub.ts"
import { AgentSdk } from "./claude/AgentSdk.ts"
import { ClaudeCode } from "./claude/ClaudeCode.ts"
import { corePlugin } from "./corePlugin.ts"
import { isLocal } from "./LocalOnly.ts"
import { CONFIG_FILE, loadConfig } from "./loadConfig.ts"
import { type Folders, ownFolderOf, startPlugins, startServerPlugin } from "./Plugins.ts"
import { SettingsStore } from "./settings/SettingsStore.ts"
import { WaitingList } from "./WaitingList.ts"
import { serveWeb } from "./web.ts"
import { type NodeHandler, webHandler } from "./webHandler.ts"

/** Hands each request to the plugin its address names: `/api/rpc/issues`. */
const route = (apps: ReadonlyMap<string, PluginApp>): PluginApp =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const app = apps.get(request.url.slice(`${RPC_PATH}/`.length).replace(/\/?([?#].*)?$/, ""))
    return yield* request.url.startsWith(`${RPC_PATH}/`) && app !== undefined
      ? app
      : Effect.succeed(HttpServerResponse.text("Not found", { status: 404 }))
  })

const guarded =
  (handler: NodeHandler): NodeHandler =>
  (request, response) => {
    if (isLocal(request, request.socket.localPort ?? 0)) return handler(request, response)
    response.writeHead(403).end("Forbidden")
  }

export interface DaiveOptions extends Folders {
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
  // Before the plugins: it hears all they say.
  const automationsApp = yield* startServerPlugin(
    automations,
    automationsPlugin({
      hub: yield* AutomationHub,
      claude: yield* ClaudeCode,
      read: yield* makeReadAutomations(projectFolder),
    }),
    {
      projectFolder,
      // Out of the project, which others write: what may run alone here is mine to say.
      stateFolder: ownFolderOf(options, "projects"),
      secretFolder: ownFolderOf(options, "credentials"),
      options: {},
      fixed: {},
    },
  )
  const plugins = yield* startPlugins(config.plugins ?? [], options)
  const parts = {
    hub: yield* ChangeHub,
    settings: yield* SettingsStore,
    waiting: yield* WaitingList,
    claude: yield* ClaudeCode,
    plugins,
    configProblem: problem,
  }
  const coreApp = yield* startServerPlugin(core, corePlugin(parts), {
    projectFolder,
    stateFolder: options.homeFolder,
    secretFolder: join(options.homeFolder, "credentials"),
    options: {},
    fixed: {},
  })

  const apps = new Map<string, PluginApp>()
  for (const { app, entry } of plugins) if (app !== null) apps.set(entry.plugin.id, app)
  if (coreApp !== null) apps.set(core.id, coreApp)
  if (automationsApp !== null) apps.set(automations.id, automationsApp)
  return yield* serveWeb({
    port: options.port ?? 8100,
    handler: guarded(webHandler(route(apps))),
    modules: plugins.flatMap(({ entry, problem }) =>
      problem !== null || entry.web === undefined
        ? []
        : [{ id: entry.plugin.id, file: fileURLToPath(entry.web) }],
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
  const shared = yield* Layer.build(Layer.merge(Shared, options.claude ?? AgentSdk))
  return yield* Effect.provide(serve(options), shared)
})
