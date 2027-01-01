import { basename } from "node:path"
import { fileURLToPath } from "node:url"
import type { DaiveConfig } from "@daive/sdk/config"
import { RPC_PATH } from "@daive/sdk/plugin"
import { Contracts, type PluginApp, type Vault } from "@daive/sdk/server"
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
import { ClaudeSettings } from "./claude/ClaudeSettings.ts"
import { corePlugin } from "./corePlugin.ts"
import { isLocal } from "./LocalOnly.ts"
import { CONFIG_FILE, loadConfig } from "./loadConfig.ts"
import { type Folders, hostPlugins, ownerOf, ownFolderOf, startServerPlugin } from "./Plugins.ts"
import { ProjectFolder } from "./ProjectFolder.ts"
import { SettingsStore } from "./settings/SettingsStore.ts"
import { WaitingList } from "./WaitingList.ts"
import { serveWeb } from "./web.ts"
import { type NodeHandler, webHandler } from "./webHandler.ts"

/** Hands each request to the plugin its address names: `/api/rpc/issues`. */
const route = (appOf: (plugin: string) => PluginApp | null | undefined): PluginApp =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const app = appOf(request.url.slice(`${RPC_PATH}/`.length).replace(/\/?([?#].*)?$/, ""))
    return yield* request.url.startsWith(`${RPC_PATH}/`) && app != null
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
      stateFolder: ownFolderOf(options),
      owner: ownerOf(options),
      options: {},
      fixed: {},
    },
  )
  const plugins = yield* hostPlugins(
    [...(config.plugins ?? []), ...(config.connectors ?? [])],
    options,
  )
  const parts = {
    hub: yield* ChangeHub,
    settings: yield* SettingsStore,
    waiting: yield* WaitingList,
    claude: yield* ClaudeCode,
    claudeSettings: yield* ClaudeSettings,
    project: basename(projectFolder),
    plugins,
    configProblem: problem,
  }
  const coreApp = yield* startServerPlugin(core, corePlugin(parts), {
    projectFolder,
    stateFolder: options.homeFolder,
    owner: "me",
    options: {},
    fixed: {},
  })

  const startedOf = (id: string) => {
    if (id === core.id) return coreApp
    if (id === automations.id) return automationsApp
    return plugins.all().find(({ entry, started }) => started !== null && entry.plugin.id === id)
      ?.started
  }
  return yield* serveWeb({
    port: options.port ?? 8100,
    handler: guarded(webHandler(route((id) => startedOf(id)?.app))),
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
