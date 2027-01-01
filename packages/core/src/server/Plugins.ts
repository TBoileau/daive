import { createHash } from "node:crypto"
import { basename, join } from "node:path"
import type { Text } from "@daive/sdk/i18n"
import { type AnyPlugin, Failure, type PluginEntry } from "@daive/sdk/plugin"
import {
  Changes,
  ClaudeFolders,
  Credentials,
  Documents,
  PluginContext,
  ProjectFiles,
  type ServerPlugin,
  Settings,
  type StartedPlugin,
  Waiting,
} from "@daive/sdk/server"
import { WORK } from "@daive/sdk/work"
import { Effect, Exit, Layer, Schema, Scope, Semaphore } from "effect"
import { AutomationHub } from "./automations/AutomationHub.ts"
import { ChangeHub } from "./ChangeHub.ts"
import { makeFileDocuments, STATE_FOLDER } from "./FileDocuments.ts"
import { ProjectFolder } from "./ProjectFolder.ts"
import { SettingsStore } from "./settings/SettingsStore.ts"
import { makeVaultDocuments } from "./vault/VaultDocuments.ts"
import { WaitingList } from "./WaitingList.ts"

/** A plugin of the config, and what became of it. */
export interface HostedPlugin {
  readonly entry: PluginEntry
  /** Whether I want it here. */
  readonly on: boolean
  /** What answers its requests; `null` when it does not run, or has no server side. */
  readonly started: StartedPlugin | null
  /** Why it does not run though it is on. */
  readonly problem: Text | null
}

/** Where a plugin runs, and what its config says to it. */
export interface PluginPlace {
  readonly projectFolder: string
  /** Where its documents are. */
  readonly stateFolder: string
  /** What its credentials are filed under in the vault. */
  readonly owner: string
  readonly claudeFolders: ClaudeFolders["Service"]
  readonly options: unknown
  readonly fixed: PluginEntry["fixed"]
}

/** What `plugin` runs with: each one has its own. */
const servicesOf = (
  plugin: AnyPlugin,
  { projectFolder, stateFolder, owner, claudeFolders, fixed }: PluginPlace,
) =>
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
          WaitingList.use((list) => list.of(plugin.id)),
        ),
        Layer.unwrap(Effect.map(AutomationHub, (hub) => hub.of(plugin))),
        Layer.effect(
          ProjectFiles,
          Effect.gen(function* () {
            const hub = yield* ChangeHub
            return (yield* ProjectFolder).of(
              // What runs and what is kept is listed from these files, whichever plugin has them.
              Effect.andThen(hub.publish(plugin.id), hub.publish(WORK)),
            )
          }),
        ),
        Layer.succeed(ClaudeFolders, claudeFolders),
        Layer.effect(Documents, makeFileDocuments(stateFolder, plugin.id)),
        Layer.effect(Credentials, makeVaultDocuments(`${owner}/${plugin.id}`)),
      ),
    ),
  )

/**
 * Opens what `plugin` runs with, for as long as the scope is open. The parts of the core are made
 * with it before they answer: they need one another.
 */
export const openPlugin = Effect.fn("openPlugin")(function* (
  plugin: AnyPlugin,
  place: PluginPlace,
) {
  const services = yield* Layer.build(servicesOf(plugin, place))
  return {
    /** Makes a part of it, with its own documents, settings and files. */
    with: <A, E, R>(made: Effect.Effect<A, E, R>) => Effect.provide(made, services),
    start: (server: ServerPlugin) => Effect.provide(server.start(place.options), services),
  }
})

/** Where Daive runs, and where it keeps what it knows of the person. */
export interface Folders {
  readonly projectFolder: string
  readonly homeFolder: string
}

/** What tells a project from the others: two may share a name, never a path. */
const nameOf = (projectFolder: string, paths: string) =>
  `${basename(projectFolder)}-${createHash("sha256").update(paths).digest("hex").slice(0, 12)}`

/** What the credentials of a project are filed under. Another home is another person to Daive. */
export const ownerOf = ({ projectFolder, homeFolder }: Folders) =>
  nameOf(projectFolder, `${projectFolder}\n${homeFolder}`)

/** Where what is mine in a project is, out of the project. */
export const ownFolderOf = ({ projectFolder, homeFolder }: Folders) =>
  join(homeFolder, "projects", nameOf(projectFolder, projectFolder))

const startEntry = Effect.fn("startEntry")(function* (
  entry: PluginEntry,
  folders: Folders,
  claudeFolders: PluginPlace["claudeFolders"],
) {
  const load = entry.server
  const server =
    load === undefined ? null : yield* Effect.tryPromise({ try: load, catch: Failure.from })
  const opened = yield* openPlugin(entry.plugin, {
    projectFolder: folders.projectFolder,
    stateFolder: join(folders.projectFolder, STATE_FOLDER),
    owner: ownerOf(folders),
    claudeFolders,
    options: entry.options,
    fixed: entry.fixed,
  })
  return server === null ? null : yield* opened.start(server.default)
})

/** The plugins of the config, which I turn on and off while Daive runs. */
export interface PluginHost {
  /** In the order of the config. */
  readonly all: () => ReadonlyArray<HostedPlugin>
  /** Starts or stops a plugin now, and remembers it for this project, on this computer. */
  readonly turn: (id: string, on: boolean) => Effect.Effect<void, Failure>
}

/**
 * Starts the plugins of the config that I did not turn off. One that fails gives back what it took
 * and says why; the others run.
 */
export const hostPlugins = Effect.fn("hostPlugins")(function* (
  entries: ReadonlyArray<PluginEntry>,
  folders: Folders,
  claudeFolders: PluginPlace["claudeFolders"],
) {
  const hub = yield* ChangeHub
  const services = yield* Effect.context<Effect.Services<ReturnType<typeof startEntry>>>()
  const whole = yield* Effect.scope
  const documents = yield* makeFileDocuments(ownFolderOf(folders), "core")
  const off = yield* documents.open("plugins-off", Schema.Array(Schema.String), [])
  const turning = yield* Semaphore.make(1)
  const scopes = new Map<string, Scope.Closeable>()

  const start = Effect.fnUntraced(function* (entry: PluginEntry) {
    const { id } = entry.plugin
    const scope = yield* Scope.fork(whole)
    const exit = yield* startEntry(entry, folders, claudeFolders).pipe(
      // First: the services hold the scope of them all, which would outlive this one.
      Scope.provide(scope),
      Effect.provide(services),
      Effect.exit,
    )
    if (Exit.isSuccess(exit)) {
      scopes.set(id, scope)
      return { entry, on: true, started: exit.value, problem: null }
    }
    yield* Scope.close(scope, exit)
    yield* Effect.logError(`The plugin "${id}" does not run`, exit.cause)
    return { entry, on: true, started: null, problem: Failure.reasonOf(exit.cause) }
  })
  const stop = Effect.fnUntraced(function* (entry: PluginEntry) {
    const scope = scopes.get(entry.plugin.id)
    scopes.delete(entry.plugin.id)
    if (scope !== undefined) yield* Scope.close(scope, Exit.void)
    return { entry, on: false, started: null, problem: null }
  })

  const unwanted = yield* off.get
  const seen = new Set<string>()
  const hosted: Array<HostedPlugin> = yield* Effect.forEach(
    entries,
    Effect.fnUntraced(function* (entry) {
      const { id } = entry.plugin
      if (seen.has(id)) {
        return {
          entry,
          on: true,
          started: null,
          problem: Failure.of(`"${id}" is listed twice.`).reason,
        }
      }
      seen.add(id)
      return yield* unwanted.includes(id) ? stop(entry) : start(entry)
    }),
  )

  return {
    all: () => hosted,
    turn: Effect.fn("PluginHost.turn")(
      function* (id, on) {
        const at = hosted.findIndex(({ entry }) => entry.plugin.id === id)
        const found = hosted[at]
        if (found === undefined) {
          return yield* Failure.of(`daive.config.ts lists no plugin "${id}".`)
        }
        if (found.on === on) return
        yield* off.update((ids) => (on ? ids.filter((one) => one !== id) : [...ids, id]))
        hosted[at] = yield* on ? start(found.entry) : stop(found.entry)
        yield* hub.publish("core")
      },
      // Half started or half stopped, it could be neither used nor turned again.
      (turned) => Effect.uninterruptible(turning.withPermits(1)(turned)),
    ),
  } satisfies PluginHost
})
