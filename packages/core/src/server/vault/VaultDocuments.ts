import { Credentials, type Documents, Vault } from "@daive/sdk/server"
import { Effect, Option, Schema, Semaphore, SubscriptionRef } from "effect"

/** The documents of an entry, by name. */
const Kept = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))

/**
 * The credentials of one plugin, all in the entry `name` of the vault: the person is asked once for
 * them. The entry is read when the first one is opened, and gone when none is left.
 */
export const makeVaultDocuments = Effect.fn("makeVaultDocuments")(function* (name: string) {
  const vault = yield* Vault
  const writing = yield* Semaphore.make(1)
  // What cannot be read is never logged: it may be a secret.
  const unreadable = Effect.logWarning(`What the vault keeps for "${name}" cannot be read.`)

  const read = Effect.gen(function* () {
    const content = yield* vault.read(name)
    const kept = Schema.decodeUnknownOption(Kept)(content ?? "{}")
    if (Option.isNone(kept)) yield* unreadable
    return Option.getOrElse(kept, () => ({}) as typeof Kept.Type)
  })
  const atStart = yield* Effect.cached(read)

  const open: Documents["Service"]["open"] = Effect.fn("Credentials.open")(
    function* (document, schema, initial) {
      const Value = Schema.toCodecJson(schema)
      const found = (yield* atStart)[document]
      const known =
        found === undefined ? Option.some(initial) : Schema.decodeUnknownOption(Value)(found)
      if (Option.isNone(known)) yield* unreadable
      const value = yield* SubscriptionRef.make(Option.getOrElse(known, () => initial))
      const encode = (one: typeof initial) => Effect.orDie(Schema.encodeEffect(Value)(one))
      const empty = JSON.stringify(yield* encode(initial))

      const save = Effect.fnUntraced(
        function* (next: typeof initial) {
          const json = yield* encode(next)
          // As it is now: another Daive on this project may have renewed what is beside.
          const { [document]: _before, ...others } = yield* read
          const kept = JSON.stringify(json) === empty ? others : { ...others, [document]: json }
          yield* vault.write(name, Object.keys(kept).length === 0 ? null : JSON.stringify(kept))
          return next
        },
        // Two documents share the entry. And once asked, the vault writes: stopping here would
        // leave Daive with what it held before.
        (saved) => Effect.uninterruptible(writing.withPermit(saved)),
      )
      return {
        get: SubscriptionRef.get(value),
        changes: SubscriptionRef.changes(value),
        update: (change) =>
          SubscriptionRef.updateAndGetEffect(value, (current) => save(change(current))),
      }
    },
  )
  return Credentials.of({ open })
})
