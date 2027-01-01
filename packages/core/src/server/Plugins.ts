import type { Text } from "@daive/sdk/i18n"
import { type AnyPlugin, Failure, type PluginEntry } from "@daive/sdk/plugin"
import {
  Changes,
  type PluginApp,
  PluginContext,
  type ServerPlugin,
  Settings,
  Waiting,
} from "@daive/sdk/server"
import { Effect, Exit, Layer, Path, Scope } from "effect"
import { ChangeHub } from "./ChangeHub.ts"
import { fileDocuments, STATE_FOLDER } from "./FileDocuments.ts"
import { SettingsStore } from "./settings/SettingsStore.ts"
import { WaitingList } from "./WaitingList.ts"

/** A plugin of the config, once Daive tried to start it. */
export interface StartedPlugin {
  readonly entry: PluginEntry
  /** What answers its requests; `null` when it does not run, or has no server side. */
  readonly app: PluginApp | null
  readonly problem: Text | null
}

/** Where a plugin runs, and what its config says to it. */
export interface PluginPlace {
  readonly projectFolder: string
  /** Where its documents are. */
  readonly stateFolder: string
  readonly options: unknown
  readonly fixed: PluginEntry["fixed"]
}

/** What `plugin` runs with: each one has its own. */
const servicesOf = (plugin: AnyPlugin, { projectFolder, stateFolder, fixed }: PluginPlace) =>
  Layer.effect(
    Settings,
    SettingsStore.use((store) => store.open(plugin, fixed)),
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(PluginContext, PluginContext.of({ id: plugin.id, projectFolder })),
        Layer.effect(
          Changes,
          Effect.map(ChangeHub, (hub) => Changes.of({ publish: hub.publish(plugin.id) })),
        ),
        Layer.effect(
          Waiting,
          Effect.map(WaitingList, (list) => list.of(plugin.id)),
        ),
        fileDocuments(stateFolder, plugin.id),
      ),
    ),
  )

/** Starts the server side of one plugin, for as long as the scope is open. */
export const startServerPlugin = Effect.fn("startServerPlugin")(function* (
  plugin: AnyPlugin,
  server: ServerPlugin | null,
  place: PluginPlace,
) {
  const services = yield* Layer.build(servicesOf(plugin, place))
  return server === null ? null : yield* Effect.provide(server.start(place.options), services)
})

const startEntry = Effect.fn("startEntry")(function* (entry: PluginEntry, projectFolder: string) {
  const load = entry.server
  const server =
    load === undefined ? null : yield* Effect.tryPromise({ try: load, catch: Failure.from })
  const path = yield* Path.Path
  return yield* startServerPlugin(entry.plugin, server?.default ?? null, {
    projectFolder,
    stateFolder: path.join(projectFolder, STATE_FOLDER),
    options: entry.options,
    fixed: entry.fixed,
  })
})

/**
 * Starts the plugins of the config. One that fails gives back what it took and says why; the
 * others run.
 */
export const startPlugins = Effect.fn("startPlugins")(function* (
  entries: ReadonlyArray<PluginEntry>,
  projectFolder: string,
) {
  const seen = new Set<string>()
  return yield* Effect.forEach(
    entries,
    Effect.fnUntraced(function* (entry) {
      const { id } = entry.plugin
      if (seen.has(id)) {
        return { entry, app: null, problem: Failure.of(`"${id}" is listed twice.`).reason }
      }
      seen.add(id)
      const scope = yield* Scope.fork(yield* Effect.scope)
      const exit = yield* startEntry(entry, projectFolder).pipe(Scope.provide(scope), Effect.exit)
      if (Exit.isSuccess(exit)) return { entry, app: exit.value, problem: null }
      yield* Scope.close(scope, exit)
      yield* Effect.logError(`The plugin "${id}" does not run`, exit.cause)
      return { entry, app: null, problem: Failure.reasonOf(exit.cause) }
    }),
  )
})
