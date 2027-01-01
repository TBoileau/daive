import { Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { AtomRpc } from "effect/reactivity"
import { type Rpc, RpcClient, RpcSerialization } from "effect/rpc"
import { type Plugin, RPC_PATH } from "../plugin/index.ts"

/**
 * What the web side of a plugin asks its server side with. `query` gives an atom that asks again
 * each time the plugin says it changed; `mutation` an atom that is set to run.
 */
export const pluginClient = <Id extends string, Rpcs extends Rpc.Any>(
  plugin: Pick<Plugin<Id, never, Rpcs>, "id" | "rpcs">,
) => {
  const protocol = RpcClient.layerProtocolHttp({ url: `${RPC_PATH}/${plugin.id}` }).pipe(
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
