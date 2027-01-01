import { Failure } from "@daive/sdk/plugin"
import { Vault } from "@daive/sdk/server"
import { Effect, Layer } from "effect"

/** What the entries of Daive are filed under: how I find them in the keychain app. */
const SERVICE = "Daive"

/** An entry of the keychain, as `@napi-rs/keyring` gives it. */
export interface KeyringEntry {
  readonly getPassword: () => Promise<string | null>
  readonly setPassword: (content: string) => Promise<void>
  readonly deleteCredential: () => Promise<boolean>
}

/** Loaded when it is needed: a computer it has no build for still runs Daive. */
const systemEntry = async (name: string): Promise<KeyringEntry> => {
  const { AsyncEntry } = await import("@napi-rs/keyring")
  // Linux has another store it may fall back to, which forgets everything when it restarts.
  return new AsyncEntry(SERVICE, name, { linux: { store: "secret-service" } })
}

/**
 * Runs one call at a time, and gives up on one after `patience`, in ms: the system may be asking the
 * person, who is not there. A call that waits holds a thread of Node, which has four: the next ones
 * stay behind it, and one given up before its turn never runs.
 */
const makeQueue = (patience: number) => {
  let last: Promise<unknown> = Promise.resolve()
  return <A>(call: () => Promise<A>) =>
    new Promise<A>((resolve, reject) => {
      let late = false
      const timer = setTimeout(() => {
        late = true
        reject(new Error("it did not answer in time."))
      }, patience)
      last = last
        .then(async () => {
          if (!late) resolve(await call())
        })
        .catch(reject)
        .finally(() => clearTimeout(timer))
    })
}

/** The vault over the entries `entryOf` gives. */
export const makeKeyring = (
  entryOf: (name: string) => Promise<KeyringEntry>,
  patience = 60_000,
) => {
  const queue = makeQueue(patience)
  const ask = <A>(name: string, verb: string, use: (entry: KeyringEntry) => Promise<A>) =>
    Effect.tryPromise({
      try: () => queue(async () => use(await entryOf(name))),
      catch: (error) =>
        Failure.of(
          `The keychain of this computer could not be ${verb}: ${Failure.from(error).message}`,
        ),
    })
  return Vault.of({
    read: (name) => ask(name, "read", (entry) => entry.getPassword()),
    write: (name, content) =>
      ask(name, "written", async (entry) => {
        await (content === null ? entry.deleteCredential() : entry.setPassword(content))
      }),
  })
}

/** The keychain of the system: Keychain on macOS, Credential Manager on Windows, Secret Service on Linux. */
export const Keyring = Layer.succeed(Vault, makeKeyring(systemEntry))
