import type { Text } from "@daive/sdk/i18n"
import { Failure, type PluginEntry } from "@daive/sdk/plugin"
import { Changes, type PluginApp, PluginContext, type ServerPlugin } from "@daive/sdk/server"
import { Effect, Exit, Layer, Scope } from "effect"
import { ChangeHub } from "./ChangeHub.ts"
import { fileDocuments } from "./FileDocuments.ts"

/** A plugin of the config, once Daive tried to start it. */
export interface StartedPlugin {
  readonly entry: PluginEntry
  /** What answers its requests; `null` when it does not run, or has no server side. */
  readonly app: PluginApp | null
  readonly problem: Text | null
}

/** What `plugin` runs with: each one has its own. */
const servicesOf = (plugin: string, projectFolder: string) =>
  Layer.mergeAll(
    Layer.succeed(PluginContext, PluginContext.of({ id: plugin, projectFolder })),
    Layer.effect(
      Changes,
      Effect.map(ChangeHub, (hub) => Changes.of({ publish: hub.publish(plugin) })),
    ),
    fileDocuments(projectFolder, plugin),
  )

/** Starts the server side of one plugin, for as long as the scope is open. */
export const startServerPlugin = Effect.fn("startServerPlugin")(function* (
  plugin: ServerPlugin,
  options: unknown,
  projectFolder: string,
) {
  const services = yield* Layer.build(servicesOf(plugin.id, projectFolder))
  return yield* Effect.provide(plugin.start(options), services)
})

const startEntry = Effect.fn("startEntry")(function* (entry: PluginEntry, projectFolder: string) {
  const load = entry.server
  if (load === undefined) return null
  const { default: plugin } = yield* Effect.tryPromise({ try: load, catch: Failure.from })
  return yield* startServerPlugin(plugin, entry.options, projectFolder)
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
