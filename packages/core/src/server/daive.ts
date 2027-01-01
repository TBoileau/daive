import { fileURLToPath } from "node:url"
import type { DaiveConfig } from "@daive/sdk/config"
import { RPC_PATH } from "@daive/sdk/plugin"
import { Contracts, type PluginApp } from "@daive/sdk/server"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpServerRequest, HttpServerResponse } from "effect/http"
import { RpcSerialization } from "effect/rpc"
import { core } from "../shared/core.ts"
import { ChangeHub } from "./ChangeHub.ts"
import { corePlugin } from "./corePlugin.ts"
import { isLocal } from "./LocalOnly.ts"
import { CONFIG_FILE, loadConfig } from "./loadConfig.ts"
import { startPlugins, startServerPlugin } from "./Plugins.ts"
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

export interface DaiveOptions {
  readonly projectFolder: string
  readonly port?: number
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
  const plugins = yield* startPlugins(config.plugins ?? [], projectFolder)
  const hub = yield* ChangeHub
  const coreApp = yield* startServerPlugin(corePlugin(hub, plugins, problem), {}, projectFolder)

  const apps = new Map([[core.id as string, coreApp]])
  for (const { app, entry } of plugins) if (app !== null) apps.set(entry.plugin.id, app)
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
  ChangeHub.layer,
  Contracts.layer,
  FetchHttpClient.layer,
  RpcSerialization.layerNdjson,
)

/**
 * Daive for one project: its plugins, what they answer and the page that shows them. It stops
 * with the scope.
 */
export const startDaive = Effect.fn("startDaive")(function* (options: DaiveOptions) {
  const shared = yield* Layer.build(Shared)
  return yield* Effect.provide(serve(options), shared)
})
