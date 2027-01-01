import { Effect, Layer, Stream, SubscriptionRef } from "effect"
import { FetchHttpClient } from "effect/http"
import { initialOf, type SettingsSpec, type ValuesOf } from "../plugin/index.ts"
import {
  Actions,
  Changes,
  Contracts,
  Credentials,
  Documents,
  Events,
  PluginContext,
  Settings,
  Waiting,
} from "../server/index.ts"

/** Documents kept nowhere: each test starts from nothing. */
const memory: Documents["Service"] = {
  open: Effect.fnUntraced(function* (_name, _schema, initial) {
    const value = yield* SubscriptionRef.make(initial)
    return {
      get: SubscriptionRef.get(value),
      changes: SubscriptionRef.changes(value),
      update: (change) => SubscriptionRef.updateAndGet(value, change),
    }
  }),
}

/** Settings nobody changes: each one is at `chosen`, or at its initial value. */
export const fixedSettings = (chosen: Readonly<Record<string, unknown>> = {}) =>
  Layer.succeed(
    Settings,
    Settings.of({
      of: <S extends SettingsSpec>({ settings }: { readonly settings: S }) => {
        const values = Object.fromEntries(
          Object.entries(settings).map(([name, setting]) => [
            name,
            chosen[name] ?? initialOf(setting),
          ]),
        ) as ValuesOf<S>
        return { get: Effect.succeed(values), changes: Stream.make(values) }
      },
    }),
  )

/** What the core gives the plugin `id`, in memory: no file, and a `fetch` that is the real one. */
export const pluginServices = (id: string) =>
  Layer.mergeAll(
    Layer.succeed(PluginContext, PluginContext.of({ id, projectFolder: "/project" })),
    Layer.succeed(Changes, Changes.of({ publish: Effect.void })),
    Layer.succeed(Waiting, Waiting.of({ show: () => Effect.void })),
    Layer.succeed(Actions, Actions.of({ provide: () => Effect.void })),
    Layer.succeed(Events, Events.of({ of: () => ({ emit: () => Effect.void }) })),
    Layer.succeed(Documents, memory),
    Layer.succeed(Credentials, memory),
    fixedSettings(),
    Contracts.layer,
    FetchHttpClient.layer,
  )

export { type FakeAnswer, type FakeRequest, fakeService } from "./fakeService.ts"
export { recordAutomation } from "./recordAutomation.ts"
