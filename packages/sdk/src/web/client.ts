import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { AtomRpc } from "effect/reactivity"
import { type Rpc, RpcClient, RpcSerialization } from "effect/rpc"
import { Socket } from "effect/socket"
import { type Plugin, RPC_PATH } from "../plugin/index.ts"

/**
 * What the web side of a plugin asks its server side with. `query` gives an atom that asks again
 * each time the plugin says it changed; `mutation` an atom that is set to run.
 *
 * `live`: for a plugin whose page follows a stream. Over HTTP each one holds a connection, and a
 * browser opens six to a server, all its tabs together: the next request would wait forever.
 */
export const pluginClient = <Id extends string, Rpcs extends Rpc.Any>(
  plugin: Pick<Plugin<Id, never, Rpcs>, "id" | "rpcs">,
  { live = false }: { readonly live?: boolean } = {},
) => {
  const url = `${RPC_PATH}/${plugin.id}`
  const protocol = live
    ? RpcClient.layerProtocolSocket({ retryTransientErrors: true }).pipe(
        Layer.provide([
          Socket.layerWebSocket(
            Effect.sync(() => `${location.origin.replace(/^http/, "ws")}${url}`),
          ),
          RpcSerialization.layerNdjson,
        ]),
        Layer.provide(Socket.layerWebSocketConstructorGlobal),
      )
    : RpcClient.layerProtocolHttp({ url }).pipe(
        Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson]),
      )
  const client = AtomRpc.Service<never>()(`@daive/plugin/${plugin.id}`, {
    group: plugin.rpcs,
    // `Rpcs` is open here: that it asks for no middleware cannot be seen, and none is offered.
    protocol: protocol as Layer.Layer<unknown>,
  })
  const query: typeof client.query = (tag, payload, options) =>
    client.query(tag, payload, { reactivityKeys: [plugin.id], ...options })
  return { query, mutation: client.mutation, runtime: client.runtime, service: client }
}
