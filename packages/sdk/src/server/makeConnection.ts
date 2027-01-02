import { Clock, Effect, Schema, type Scope, Semaphore, Stream } from "effect"
import { Account, Failure } from "../plugin/index.ts"
import type { Contracts } from "./Contracts.ts"
import { Changes, Credentials } from "./services.ts"

/** What a service gave to act for someone. */
export const Grant = Schema.Struct({
  account: Account,
  /** The address of the service that gave it: no other is ever sent it. */
  from: Schema.String,
  /** `token`: pasted by the person. `oauth`: given by the service once they signed in there. */
  kind: Schema.Literals(["token", "oauth"]),
  token: Schema.String,
  /** What gives the next token, and when this one ends, in ms since the epoch. */
  refresh: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.Number),
})
export type Grant = typeof Grant.Type

/** What a new token comes with. */
export type Renewed = Pick<Grant, "token" | "refresh" | "expiresAt">

export interface Connection {
  /** The account it is connected to; `null` when it is not. */
  readonly account: Effect.Effect<Account | null>
  /** The grant to ask the service with, renewed first when it is about to end. */
  readonly grant: Effect.Effect<Grant, Failure>
  readonly connect: (grant: Grant) => Effect.Effect<void, Failure>
  readonly disconnect: Effect.Effect<void, Failure>
}

/** A token is renewed this long before it ends: a request never leaves with one that just did. */
const MARGIN = 60_000

/**
 * The connection of this project to a service: kept out of the project, renewed when needed, and
 * `whileConnected` run for as long as there is one.
 */
export const makeConnection = Effect.fn("makeConnection")(function* (options: {
  /** Where the service is, as the settings say now. */
  readonly address: Effect.Effect<string>
  readonly renew: (refresh: string) => Effect.Effect<Renewed, Failure>
  /** Started again for each account. */
  readonly whileConnected: (
    connection: Connection,
    account: Account,
  ) => Effect.Effect<void, never, Contracts | Scope.Scope>
}) {
  const credentials = yield* Credentials
  const changes = yield* Changes
  const kept = yield* credentials.open("grant", Schema.NullOr(Grant), null)
  const lock = yield* Semaphore.make(1)

  const current = Effect.zipWith(kept.get, options.address, (grant, address) =>
    grant?.from === address ? grant : null,
  )
  const held = Effect.flatMap(current, (grant) =>
    grant === null ? Effect.fail(Failure.of("Not connected.")) : Effect.succeed(grant),
  )
  const connection: Connection = {
    account: Effect.map(current, (grant) => grant?.account ?? null),
    grant: Effect.gen(function* () {
      const grant = yield* held
      const now = yield* Clock.currentTimeMillis
      if (grant.refresh === null || grant.expiresAt === null || now < grant.expiresAt - MARGIN) {
        return grant
      }
      // To the end once it is asked, even when who needed it left: the service forgets the old one.
      return yield* options.renew(grant.refresh).pipe(
        Effect.map((renewed) => ({ ...grant, ...renewed })),
        Effect.tap((renewed) => kept.update(() => renewed)),
        Effect.uninterruptible,
      )
      // One at a time: a refresh token is good once.
    }).pipe(lock.withPermit),
    connect: (grant) =>
      kept.update(() => grant).pipe(lock.withPermit, Effect.andThen(changes.publish)),
    disconnect: kept.update(() => null).pipe(lock.withPermit, Effect.andThen(changes.publish)),
  }
  yield* kept.changes.pipe(
    Stream.map((grant) => grant?.account ?? null),
    Stream.changesWith((a, b) => a?.id === b?.id && a?.space === b?.space),
    Stream.switchMap((account) =>
      account === null
        ? Stream.empty
        : options
            .whileConnected(connection, account)
            .pipe(Effect.andThen(Effect.never), Stream.fromEffect, Stream.scoped),
    ),
    Stream.runDrain,
    Effect.forkScoped,
  )
  return connection
})
