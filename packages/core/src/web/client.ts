import { Failure } from "@daive/sdk/plugin"
import { pluginClient } from "@daive/sdk/web"
import { Effect, Schedule, Stream } from "effect"
import { Reactivity } from "effect/reactivity"
import { core } from "../shared/core.ts"

/** A lost connection is asked for again; what the server refused is not. */
export const again = Schedule.spaced("2 seconds").pipe(
  Schedule.while(({ input }) => !(input instanceof Failure)),
)

export const coreClient = pluginClient(core, { live: true })

/** Asks again what a plugin answered, each time it says it changed. Mounted once by the shell. */
export const changesAtom = coreClient.runtime.atom(
  Stream.unwrap(
    coreClient.service.use((ask) => Effect.succeed(ask("WatchChanges", undefined))),
  ).pipe(
    Stream.retry(again),
    Stream.tap((plugin) => Reactivity.invalidate([plugin])),
  ),
)
