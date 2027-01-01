import type { Text } from "@daive/sdk/i18n"
import { type AnyPlugin, eventKindOf, Failure } from "@daive/sdk/plugin"
import { type Action, Actions, Events, type Happened } from "@daive/sdk/server"
import { Context, Effect, Layer, PubSub, type Scope } from "effect"

/** An action, under the name scripts and agents know it by. */
export interface Offered {
  /** `issues.comment` */
  readonly id: string
  readonly action: Action<unknown>
}

/** What the plugins let scripts and agents do, and what they say happens. */
export class AutomationHub extends Context.Service<
  AutomationHub,
  {
    /** What `plugin` offers and says goes through these. */
    readonly of: (plugin: AnyPlugin) => Layer.Layer<Actions | Events>
    readonly actions: Effect.Effect<ReadonlyArray<Offered>>
    readonly action: (id: string) => Effect.Effect<Offered, Failure>
    /** Every kind of event the plugins may say. */
    readonly types: Effect.Effect<ReadonlyArray<{ readonly type: string; readonly title: Text }>>
    /** What happens from now on, for as long as the scope is open. */
    readonly listen: Effect.Effect<
      PubSub.Subscription<Happened & { readonly type: string }>,
      never,
      Scope.Scope
    >
  }
>()("@daive/core/AutomationHub") {
  static readonly layer = Layer.effect(
    AutomationHub,
    Effect.gen(function* () {
      const happening = yield* PubSub.unbounded<Happened & { readonly type: string }>()
      const offered = new Map<string, Offered>()
      const types = new Map<string, Text>()
      return AutomationHub.of({
        of: (plugin) =>
          Layer.mergeAll(
            Layer.succeed(
              Actions,
              Actions.of({
                provide: (action) => {
                  const id = `${plugin.id}.${action.name}`
                  // Its input is read with its own schema before it runs: what it is matters to it alone.
                  const entry = { id, action: action as unknown as Action<unknown> }
                  return Effect.acquireRelease(
                    Effect.sync(() => void offered.set(id, entry)),
                    () =>
                      Effect.sync(() => {
                        if (offered.get(id) === entry) offered.delete(id)
                      }),
                  )
                },
              }),
            ),
            Layer.effect(
              Events,
              Effect.acquireRelease(
                Effect.sync(() => {
                  for (const [event, title] of Object.entries(plugin.events)) {
                    types.set(`${plugin.id}.${event}`, eventKindOf(title).title)
                  }
                  return Events.of({
                    of: () => ({
                      emit: (event, happened) =>
                        Effect.asVoid(
                          PubSub.publish(happening, { type: `${plugin.id}.${event}`, ...happened }),
                        ),
                    }),
                  })
                }),
                () =>
                  Effect.sync(() => {
                    for (const event of Object.keys(plugin.events)) {
                      types.delete(`${plugin.id}.${event}`)
                    }
                  }),
              ),
            ),
          ),
        actions: Effect.sync(() => [...offered.values()]),
        action: (id) =>
          Effect.suspend(() => {
            const found = offered.get(id)
            return found === undefined
              ? Effect.fail(Failure.of(`No plugin offers "${id}".`))
              : Effect.succeed(found)
          }),
        types: Effect.sync(() => [...types].map(([type, title]) => ({ type, title }))),
        listen: PubSub.subscribe(happening),
      })
    }),
  )
}
