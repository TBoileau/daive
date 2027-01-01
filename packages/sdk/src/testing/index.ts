import { Effect, Layer, SubscriptionRef } from "effect"
import { FetchHttpClient } from "effect/http"
import { Changes, Contracts, Documents, PluginContext } from "../server/index.ts"

/** Documents kept nowhere: each test starts from nothing. */
export const MemoryDocuments = Layer.succeed(
  Documents,
  Documents.of({
    open: Effect.fnUntraced(function* (_name, _schema, initial) {
      const value = yield* SubscriptionRef.make(initial)
      return {
        get: SubscriptionRef.get(value),
        changes: SubscriptionRef.changes(value),
        update: (change) => SubscriptionRef.updateAndGet(value, change),
      }
    }),
  }),
)

/** What the core gives the plugin `id`, in memory: no file, and a `fetch` that is the real one. */
export const pluginServices = (id: string) =>
  Layer.mergeAll(
    Layer.succeed(PluginContext, PluginContext.of({ id, projectFolder: "/project" })),
    Layer.succeed(Changes, Changes.of({ publish: Effect.void })),
    MemoryDocuments,
    Contracts.layer,
    FetchHttpClient.layer,
  )
