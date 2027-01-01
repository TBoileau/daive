import { pathToFileURL } from "node:url"
import type { DaiveConfig } from "@daive/sdk/config"
import { Failure } from "@daive/sdk/plugin"
import { Effect, FileSystem, Path, Predicate } from "effect"

export const CONFIG_FILE = "daive.config.ts"

const isConfig = (given: unknown): given is DaiveConfig =>
  Predicate.isObject(given) &&
  [(given as DaiveConfig).plugins, (given as DaiveConfig).connectors].every(
    (listed) => listed === undefined || Array.isArray(listed),
  )

/** What the project uses, as its `daive.config.ts` says; nothing when it has none. */
export const loadConfig = Effect.fn("loadConfig")(function* (projectFolder: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const file = path.join(projectFolder, CONFIG_FILE)
  if (!(yield* fs.exists(file).pipe(Effect.orElseSucceed(() => false)))) return {}
  const loaded = yield* Effect.tryPromise({
    try: (): Promise<{ readonly default?: unknown }> => import(pathToFileURL(file).href),
    catch: (error) => Failure.of(`${CONFIG_FILE}: ${Failure.from(error).message}`),
  })
  if (isConfig(loaded.default)) return loaded.default
  return yield* Failure.of(
    `${CONFIG_FILE} must export defineConfig({ plugins: [...], connectors: [...] }) by default.`,
  )
})
