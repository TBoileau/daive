import { Context, Effect, Layer, type Scope, Stream, SubscriptionRef } from "effect"

/**
 * A port between plugins: a domain plugin owns it and reads what fills it, a connector fills it.
 * Neither knows the other is there.
 */
export interface Contract<Source extends { readonly id: string }> {
  readonly id: string
  readonly Source?: Source
}

/** `defineContract<IssueSource>()("issues.source")` */
export const defineContract =
  <Source extends { readonly id: string }>() =>
  (id: string): Contract<Source> => ({ id })

type AnySource = { readonly id: string }

/** Who fills which contract, among the plugins that run. */
export class Contracts extends Context.Service<
  Contracts,
  {
    /** Fills `contract` for as long as the plugin runs. */
    readonly provide: <Source extends AnySource>(
      contract: Contract<Source>,
      source: Source,
    ) => Effect.Effect<void, never, Scope.Scope>
    /** What fills it now, in the order it came. */
    readonly sources: <Source extends AnySource>(
      contract: Contract<Source>,
    ) => Effect.Effect<ReadonlyArray<Source>>
    /** What fills it now, then again each time one comes or goes. */
    readonly changes: <Source extends AnySource>(
      contract: Contract<Source>,
    ) => Stream.Stream<ReadonlyArray<Source>>
  }
>()("@daive/sdk/Contracts") {
  static readonly layer = Layer.effect(
    Contracts,
    Effect.gen(function* () {
      const filled = yield* SubscriptionRef.make<
        ReadonlyArray<{ readonly contract: string; readonly source: AnySource }>
      >([])
      const of = <Source extends AnySource>(
        all: ReadonlyArray<{ readonly contract: string; readonly source: AnySource }>,
        contract: Contract<Source>,
      ) =>
        // Only `provide` adds to it, under the id of a contract of the same `Source`.
        all.filter((one) => one.contract === contract.id).map((one) => one.source as Source)

      return Contracts.of({
        provide: (contract, source) => {
          const entry = { contract: contract.id, source }
          return Effect.acquireRelease(
            SubscriptionRef.update(filled, (all) => [...all, entry]),
            () => SubscriptionRef.update(filled, (all) => all.filter((one) => one !== entry)),
          )
        },
        sources: (contract) => Effect.map(SubscriptionRef.get(filled), (all) => of(all, contract)),
        changes: (contract) =>
          SubscriptionRef.changes(filled).pipe(
            Stream.map((all) => of(all, contract)),
            Stream.changesWith(
              (a, b) => a.length === b.length && a.every((source, index) => source === b[index]),
            ),
          ),
      })
    }),
  )
}
