import { Credentials, Vault } from "@daive/sdk/server"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Redacted, Schema } from "effect"
import { type KeyringEntry, makeKeyring } from "./Keyring.ts"
import { makeVaultDocuments } from "./VaultDocuments.ts"

/** A keychain in memory, and how many times it was read. */
const makeMemory = (entries = new Map<string, string>()) => {
  const memory = { entries, reads: 0 }
  const entryOf = async (name: string): Promise<KeyringEntry> => ({
    getPassword: async () => {
      memory.reads += 1
      return entries.get(name) ?? null
    },
    setPassword: async (content) => void entries.set(name, content),
    deleteCredential: async () => entries.delete(name),
  })
  return { ...memory, memory, vault: makeKeyring(entryOf) }
}

const Token = Schema.NullOr(Schema.String)
const Secrets = Schema.Record(Schema.String, Schema.RedactedFromValue(Schema.String))

/** The two documents of a plugin, opened as at a start of Daive. */
const start = (vault: Vault["Service"]) =>
  Effect.gen(function* () {
    const { open } = yield* Credentials
    return {
      grant: yield* open("grant", Token, null),
      secrets: yield* open("secrets", Secrets, {}),
    }
  }).pipe(
    Effect.provide(
      Layer.effect(Credentials, makeVaultDocuments("shop/github")).pipe(
        Layer.provide(Layer.succeed(Vault, vault)),
      ),
    ),
  )

describe("the credentials of a plugin", () => {
  it.effect("are in one entry, read once at start, and found again at the next start", () =>
    Effect.gen(function* () {
      const { memory, vault } = makeMemory()
      const first = yield* start(vault)
      assert.strictEqual(memory.reads, 1)
      yield* Effect.all([first.grant.update(() => "one"), first.secrets.update((all) => all)], {
        concurrency: "unbounded",
      })
      assert.deepStrictEqual([...memory.entries], [["shop/github", '{"grant":"one"}']])
      assert.strictEqual(yield* (yield* start(vault)).grant.get, "one")
    }),
  )

  it.effect("keep what another Daive on the project wrote beside them", () =>
    Effect.gen(function* () {
      const { entries, vault } = makeMemory()
      const [first, second] = [yield* start(vault), yield* start(vault)]
      yield* first.grant.update(() => "renewed")
      yield* second.secrets.update(() => ({ key: Redacted.make("s3cret") }))
      assert.deepStrictEqual(JSON.parse(entries.get("shop/github") ?? ""), {
        grant: "renewed",
        secrets: { key: "s3cret" },
      })
    }),
  )

  it.effect("leave nothing behind once forgotten", () =>
    Effect.gen(function* () {
      const { entries, vault } = makeMemory(new Map([["shop/github", '{"grant":"one"}']]))
      const { grant } = yield* start(vault)
      yield* grant.update(() => null)
      assert.strictEqual(entries.size, 0)
    }),
  )

  it.effect("are asked for again when they cannot be read", () =>
    Effect.gen(function* () {
      for (const torn of ["{ torn", '{"grant":1}']) {
        const { grant } = yield* start(makeMemory(new Map([["shop/github", torn]])).vault)
        assert.strictEqual(yield* grant.get, null)
      }
    }),
  )
})

describe("a keychain that does not answer", () => {
  const refusing = makeKeyring(() => Promise.reject(new Error("User canceled")))

  it.effect("says so when it is read, and when it is written", () =>
    Effect.gen(function* () {
      const read = yield* Effect.flip(refusing.read("shop/github"))
      assert.include(read.message, "could not be read: User canceled")
      const written = yield* Effect.flip(refusing.write("shop/github", "a-token"))
      assert.include(written.message, "could not be written: User canceled")
      assert.notInclude(written.message, "a-token")
    }),
  )

  it.effect("keeps the value Daive had", () =>
    Effect.gen(function* () {
      const { vault } = makeMemory()
      const { grant } = yield* start({ ...vault, write: refusing.write })
      yield* Effect.flip(grant.update(() => "one"))
      assert.strictEqual(yield* grant.get, null)
    }),
  )

  it.live("does not hold Daive for ever, nor writes once given up", () =>
    Effect.gen(function* () {
      const asked: Array<string> = []
      let answer = () => {}
      const silent = makeKeyring((name) => {
        asked.push(name)
        return new Promise((_, reject) => {
          answer = () => reject(new Error("User canceled"))
        })
      }, 10)
      // As `save` does: what cannot be interrupted must end too.
      const failed = yield* Effect.flip(Effect.uninterruptible(silent.write("one", "a")))
      assert.include(failed.message, "in time")
      yield* Effect.flip(silent.write("two", "b"))
      answer()
      yield* Effect.sleep("5 millis")
      assert.deepStrictEqual(asked, ["one"])
    }),
  )
})
