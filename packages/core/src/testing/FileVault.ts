import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Failure } from "@daive/sdk/plugin"
import { Vault } from "@daive/sdk/server"
import { Effect, Layer } from "effect"

/**
 * A vault in plain files, for a demo or a test: the keychain of the person is left alone. Never for
 * a real credential.
 */
export const makeFileVault = (folder: string) => {
  const fileOf = (entry: string) => join(folder, `${entry}.json`)
  return Layer.succeed(
    Vault,
    Vault.of({
      read: (entry) =>
        Effect.tryPromise({
          try: () =>
            readFile(fileOf(entry), "utf8").catch((error: NodeJS.ErrnoException) => {
              if (error.code === "ENOENT") return null
              throw error
            }),
          catch: Failure.from,
        }),
      write: (entry, content) =>
        Effect.tryPromise({
          try: async () => {
            if (content === null) return rm(fileOf(entry), { force: true })
            await mkdir(dirname(fileOf(entry)), { recursive: true, mode: 0o700 })
            await writeFile(fileOf(entry), content, { mode: 0o600 })
          },
          catch: Failure.from,
        }),
    }),
  )
}
