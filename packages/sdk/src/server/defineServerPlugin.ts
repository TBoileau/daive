import { Effect, Layer, Schema, type Scope } from "effect"
import type { HttpClient, HttpServerRequest, HttpServerResponse } from "effect/http"
import { type Rpc, type RpcSerialization, RpcServer } from "effect/rpc"
import { Failure, type Plugin } from "../plugin/index.ts"
import type { Actions, Events } from "./automation.ts"
import type { Contracts } from "./Contracts.ts"
import type {
  Changes,
  Credentials,
  Documents,
  PluginContext,
  Settings,
  Waiting,
} from "./services.ts"

/** What the core gives every plugin. */
export type PluginServices =
  | PluginContext
  | Changes
  | Documents
  | Credentials
  | Settings
  | Waiting
  | Actions
  | Events
  | Contracts
  | HttpClient.HttpClient

/** What answers the requests made to one plugin. */
export type PluginApp = Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  never,
  Scope.Scope | HttpServerRequest.HttpServerRequest
>

/** The server side of a plugin, as the core runs it. */
export interface ServerPlugin {
  readonly id: string
  /** Starts it with what its config says; it stops with the scope. */
  readonly start: (
    options: unknown,
  ) => Effect.Effect<
    PluginApp,
    Failure,
    PluginServices | RpcSerialization.RpcSerialization | Scope.Scope
  >
}

/**
 * The server side of a plugin: a layer that answers its requests, and whatever else it runs. A
 * layer that fails stops that plugin alone, with its reason on the plugins page.
 */
export const defineServerPlugin = <
  Id extends string,
  Options extends Schema.Codec<unknown, unknown>,
  Rpcs extends Rpc.Any,
>(
  plugin: Plugin<Id, Options, Rpcs>,
  layer: (options: Options["Type"]) => Layer.Layer<Rpc.ToHandler<Rpcs>, Failure, PluginServices>,
): ServerPlugin => ({
  id: plugin.id,
  start: Effect.fn("ServerPlugin.start")(function* (given) {
    const options = yield* Schema.decodeUnknownEffect(plugin.options)(given).pipe(
      Effect.mapError((error) => Failure.of(`Its options in daive.config.ts: ${error.message}`)),
    )
    const handlers = yield* Layer.build(layer(options))
    // `Rpcs` is open here: that it asks for no middleware cannot be seen, and none is offered.
    const app = RpcServer.toHttpEffect(plugin.rpcs) as Effect.Effect<
      PluginApp,
      never,
      Rpc.ToHandler<Rpcs> | RpcSerialization.RpcSerialization | Scope.Scope
    >
    return yield* Effect.provide(app, handlers)
  }),
})
