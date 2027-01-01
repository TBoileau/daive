import type { IncomingMessage } from "node:http"
import type { Duplex } from "node:stream"
import type { PluginApp } from "@daive/sdk/server"
import { NodeHttpServer, NodeWS } from "@effect/platform-node"
import { Effect } from "effect"

export type NodeUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => void

/** Opens the WebSockets of a Node server with an app of Effect, closed with the scope. */
export const upgradeHandler = Effect.fn("upgradeHandler")(function* (app: PluginApp) {
  const sockets = yield* Effect.acquireRelease(
    Effect.sync(() => new NodeWS.WebSocketServer({ noServer: true })),
    (server) =>
      Effect.sync(() => {
        for (const client of server.clients) client.terminate()
        server.close()
      }),
  )
  const scope = yield* Effect.scope
  return (yield* NodeHttpServer.makeUpgradeHandler(Effect.succeed(sockets), app, {
    scope,
  })) satisfies NodeUpgrade
})
