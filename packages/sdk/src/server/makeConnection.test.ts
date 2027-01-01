import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { literal } from "../i18n/index.ts"
import { Failure } from "../plugin/index.ts"
import { pluginServices } from "../testing/index.ts"
import { type Grant, makeConnection } from "./makeConnection.ts"

const grant: Grant = {
  account: { id: "u1", name: "Ada", space: "Acme" },
  from: "https://one.test",
  kind: "oauth",
  token: "first",
  refresh: "r1",
  expiresAt: 3_600_000,
}

const address = Effect.succeed(grant.from)

describe("a connection", () => {
  it.effect("renews its token once, just before it ends", () =>
    Effect.gen(function* () {
      const renewals: Array<string> = []
      const connection = yield* makeConnection({
        address,
        renew: (refresh) =>
          Effect.sync(() => {
            renewals.push(refresh)
            return { token: "second", refresh: "r2", expiresAt: 90_000_000 }
          }),
        whileConnected: () => Effect.void,
      })
      yield* connection.connect(grant)
      assert.strictEqual((yield* connection.grant).token, "first")
      yield* TestClock.adjust("59 minutes")
      const both = yield* Effect.all([connection.grant, connection.grant], {
        concurrency: "unbounded",
      })
      assert.deepStrictEqual(
        both.map(({ token }) => token),
        ["second", "second"],
      )
      assert.deepStrictEqual(renewals, ["r1"])
    }).pipe(Effect.scoped, Effect.provide(pluginServices("test"))),
  )

  it.effect("gives nothing to another address than the one that gave it", () =>
    Effect.gen(function* () {
      let now = grant.from
      const connection = yield* makeConnection({
        address: Effect.sync(() => now),
        renew: () => Effect.die("It must not ask."),
        whileConnected: () => Effect.void,
      })
      yield* connection.connect({ ...grant, expiresAt: 0 })
      now = "https://two.test"
      assert.isNull(yield* connection.account)
      assert.deepStrictEqual(
        (yield* Effect.flip(connection.grant)).reason,
        literal("Not connected."),
      )
    }).pipe(Effect.scoped, Effect.provide(pluginServices("test"))),
  )

  it.live("keeps a renewed token even when nobody waits for it any more", () =>
    Effect.gen(function* () {
      const renewed = { token: "second", refresh: "r2", expiresAt: Number.MAX_SAFE_INTEGER }
      const connection = yield* makeConnection({
        address,
        renew: () => Effect.as(Effect.sleep("50 millis"), renewed),
        whileConnected: () => Effect.void,
      })
      yield* connection.connect({ ...grant, expiresAt: 0 })
      yield* Effect.timeoutOption(connection.grant, "10 millis")
      assert.strictEqual((yield* connection.grant).token, "second")
    }).pipe(Effect.scoped, Effect.provide(pluginServices("test"))),
  )

  it.live("runs what it brings while connected, and stops it after", () =>
    Effect.gen(function* () {
      const seen: Array<string> = []
      const connection = yield* makeConnection({
        address,
        renew: () => Effect.fail(Failure.of("No.")),
        whileConnected: (_connection, { name }) =>
          Effect.acquireRelease(
            Effect.sync(() => seen.push(`+${name}`)),
            () => Effect.sync(() => seen.push(`-${name}`)),
          ).pipe(Effect.asVoid),
      })
      yield* connection.connect(grant)
      yield* Effect.sleep("20 millis")
      yield* connection.disconnect
      yield* Effect.sleep("20 millis")
      assert.deepStrictEqual(seen, ["+Ada", "-Ada"])
      assert.deepStrictEqual(
        (yield* Effect.flip(connection.grant)).reason,
        literal("Not connected."),
      )
    }).pipe(Effect.scoped, Effect.provide(pluginServices("test"))),
  )
})
