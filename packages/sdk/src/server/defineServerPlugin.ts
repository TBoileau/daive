import { Context, Effect, Layer, Schema, type Scope } from "effect"
import {
  Headers,
  type HttpClient,
  type HttpServerRequest,
  type HttpServerResponse,
} from "effect/http"
import { type Rpc, RpcSchema, type RpcSerialization, RpcServer } from "effect/rpc"
import { type About, Failure, type Plugin, RequestAbout } from "../plugin/index.ts"
import type { Actions, Events } from "./automation.ts"
import type { Contracts } from "./Contracts.ts"
import type {
  Changes,
  Credentials,
  Documents,
  PluginContext,
  ProjectFiles,
  Settings,
  Waiting,
} from "./services.ts"

/** What the core gives every plugin. */
export type PluginServices =
  | PluginContext
  | Changes
  | Documents
  | ProjectFiles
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

/** A request of a plugin, for who makes it without its page: Dave, in my name. */
export interface PluginRequest {
  /** `RefreshIssues` */
  readonly name: string
  readonly about: About
  readonly input: Schema.Codec<unknown, unknown>
  /** With what `input` read; what it gives is ready to be sent as JSON. */
  readonly make: (input: unknown) => Effect.Effect<unknown, Failure>
}

/** What a plugin answers, once it runs. */
export interface StartedPlugin {
  readonly app: PluginApp
  /** Those that give one answer: one that follows something is for a page. */
  readonly requests: ReadonlyArray<PluginRequest>
}

/** The server side of a plugin, as the core runs it. */
export interface ServerPlugin {
  readonly id: string
  /** Starts it with what its config says; it stops with the scope. */
  readonly start: (
    options: unknown,
  ) => Effect.Effect<
    StartedPlugin,
    Failure,
    PluginServices | RpcSerialization.RpcSerialization | Scope.Scope
  >
}

const requestsOf = (
  group: { readonly requests: ReadonlyMap<string, Rpc.Any> },
  handlers: Context.Context<never>,
): ReadonlyArray<PluginRequest> =>
  // The group forgot what its requests are: each one is read with its own schemas.
  [...(group.requests as ReadonlyMap<string, Rpc.AnyWithProps>).values()]
    .filter(({ successSchema }) => !RpcSchema.isStreamSchema(successSchema))
    .map((rpc) => ({
      name: rpc._tag,
      about: Context.get(rpc.annotations, RequestAbout),
      input: rpc.payloadSchema as unknown as Schema.Codec<unknown, unknown>,
      make: Effect.fnUntraced(function* (input: unknown) {
        const { handler, context } = Context.getUnsafe(
          handlers,
          Context.Service<Rpc.Handler<string>>(rpc.key),
        )
        const answer =
          yield* // No client asks: what is not there is what a handler of a plugin never looks at.
          (
            handler(input, {
              rpc,
              headers: Headers.empty,
              remoteParentSpan: undefined,
            } as unknown as Parameters<typeof handler>[1]) as Effect.Effect<unknown, unknown>
          ).pipe(Effect.provide(context), Effect.mapError(toFailure))
        return yield* Schema.encodeUnknownEffect(
          Schema.toCodecJson(rpc.successSchema as unknown as Schema.Codec<unknown, unknown>),
        )(answer).pipe(Effect.mapError(toFailure))
      }),
    }))

const toFailure = (error: unknown) => (error instanceof Failure ? error : Failure.from(error))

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
    return {
      app: yield* Effect.provide(app, handlers),
      requests: requestsOf(plugin.rpcs, handlers),
    }
  }),
})
