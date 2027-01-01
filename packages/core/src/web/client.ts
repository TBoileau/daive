import { pluginClient } from "@daive/sdk/web"
import { Effect, Stream } from "effect"
import { Reactivity } from "effect/reactivity"
import { core } from "../shared/core.ts"

export const coreClient = pluginClient(core)

/** Asks again what a plugin answered, each time it says it changed. Mounted once by the shell. */
export const changesAtom = coreClient.runtime.atom(
  Stream.unwrap(
    coreClient.service.use((ask) => Effect.succeed(ask("WatchChanges", undefined))),
  ).pipe(Stream.tap((plugin) => Reactivity.invalidate([plugin]))),
)
