import { Context, Effect, Layer, PubSub, Stream } from "effect"

/** Carries "this plugin changed" from the plugins to the pages that are open. */
export class ChangeHub extends Context.Service<
  ChangeHub,
  {
    readonly publish: (plugin: string) => Effect.Effect<void>
    readonly changes: Stream.Stream<string>
  }
>()("@daive/core/ChangeHub") {
  static readonly layer = Layer.effect(
    ChangeHub,
    Effect.gen(function* () {
      const hub = yield* PubSub.unbounded<string>()
      return ChangeHub.of({
        publish: (plugin) => Effect.asVoid(PubSub.publish(hub, plugin)),
        changes: Stream.fromPubSub(hub),
      })
    }),
  )
}
