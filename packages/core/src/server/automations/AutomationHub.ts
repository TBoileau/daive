import type { Text } from "@daive/sdk/i18n"
import { type AnyPlugin, type EventKind, Failure } from "@daive/sdk/plugin"
import type { JsonSchema } from "@daive/sdk/schema"
import { type Action, Actions, Events, type Happened, Runner } from "@daive/sdk/server"
import { Context, Effect, Layer, PubSub, Schema, type Scope } from "effect"
import type { ToolOffer } from "../claude/actionServer.ts"

/** An action, under the name scripts and agents know it by. */
export interface Offered {
  /** `issues.comment` */
  readonly id: string
  readonly action: Action<unknown>
  /** The name of the plugin that offers it. */
  readonly from: Text
  /** What its input is, where it is known better than from its schema. */
  readonly input?: JsonSchema
  /** What runs is a file of the project: a mark of it, for what I allow is that file alone. */
  readonly digest?: string
  /** What it starts, which is the same under another name or under none: `script/tidy`. */
  readonly starts?: string
  /** Starts it and comes back at once, when its run is long: nobody waits for what it gives. */
  readonly launch?: (input: unknown) => Effect.Effect<unknown, Failure>
}

export const offeredIn = (all: ReadonlyArray<Offered>, id: string) => {
  const found = all.find((one) => one.id === id)
  return found === undefined
    ? Effect.fail(Failure.of(`No plugin offers "${id}".`))
    : Effect.succeed(found)
}

/** What is read of a schema, kept with it: each session asks for all of them. */
const described = new WeakMap<object, JsonSchema>()
export const describe = (schema: Schema.Top): JsonSchema => {
  const before = described.get(schema)
  if (before !== undefined) return before
  const { schema: read, definitions } = Schema.toJsonSchemaDocument(schema)
  const found = { ...read, $defs: definitions }
  described.set(schema, found)
  return found
}

/** What an action is asked with, as Claude is told. */
export const offerOf = ({ id, action, input }: Offered): ToolOffer => ({
  ...{ id, help: action.help },
  input: input ?? describe(action.input),
})

/** Reads what Claude or a script gives to the action or the request `id`. */
export const readInput =
  <A>(id: string, input: Schema.Codec<A, unknown>) =>
  (given: unknown): Effect.Effect<A, Failure> =>
    Schema.decodeUnknownEffect(input)(given ?? {}).pipe(
      Effect.mapError(({ message }) => Failure.of(`The input of ${id}: ${message}`)),
    )

export interface Said extends Happened {
  /** `issues.created` */
  readonly type: string
}

/** What the plugins let scripts and agents do, and what they say happens. */
export class AutomationHub extends Context.Service<
  AutomationHub,
  {
    /** What `plugin` offers and says goes through these. */
    readonly of: (plugin: AnyPlugin) => Layer.Layer<Actions | Events | Runner>
    /** What starts something for the plugins: it is made once the runs are. */
    readonly runWith: (runner: Runner["Service"]) => Effect.Effect<void>
    /** What is offered besides, asked again each time: it comes and goes with the files. */
    readonly also: (offered: Effect.Effect<ReadonlyArray<Offered>>) => Effect.Effect<void>
    readonly actions: Effect.Effect<ReadonlyArray<Offered>>
    readonly action: (id: string) => Effect.Effect<Offered, Failure>
    /** Every kind of event the plugins may say. */
    readonly types: Effect.Effect<
      ReadonlyArray<{ readonly type: string; readonly kind: EventKind }>
    >
    readonly say: (said: Said) => Effect.Effect<void>
    /** What happens from now on, for as long as the scope is open. */
    readonly listen: Effect.Effect<PubSub.Subscription<Said>, never, Scope.Scope>
  }
>()("@daive/core/AutomationHub") {
  static readonly layer = Layer.effect(
    AutomationHub,
    Effect.gen(function* () {
      const happening = yield* PubSub.unbounded<Said>()
      const offered = new Map<string, Offered>()
      const types = new Map<string, EventKind>()
      let start: Runner["Service"]["start"] = () =>
        Effect.fail(Failure.of("Daive is not ready to start anything."))
      let besides: Effect.Effect<ReadonlyArray<Offered>> = Effect.succeed([])
      const say = (said: Said) => Effect.asVoid(PubSub.publish(happening, said))
      return AutomationHub.of({
        of: (plugin) =>
          Layer.mergeAll(
            Layer.succeed(Runner, Runner.of({ start: (asked) => start(asked) })),
            Layer.succeed(
              Actions,
              Actions.of({
                provide: (action) => {
                  const id = `${plugin.id}.${action.name}`
                  // Its input is read with its own schema before it runs: what it is matters to it alone.
                  const entry = {
                    id,
                    from: plugin.name,
                    action: action as unknown as Action<unknown>,
                  }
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
                  for (const [event, kind] of Object.entries(plugin.events)) {
                    types.set(`${plugin.id}.${event}`, kind)
                  }
                  return Events.of({
                    of: () => ({
                      emit: (event, happened) =>
                        say({ type: `${plugin.id}.${event}`, ...happened }),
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
        runWith: (runner) =>
          Effect.sync(() => {
            start = runner.start
          }),
        also: (more) =>
          Effect.sync(() => {
            besides = more
          }),
        actions: Effect.suspend(() =>
          Effect.map(besides, (more) => [...offered.values(), ...more]),
        ),
        action: Effect.fnUntraced(function* (id) {
          return offered.get(id) ?? (yield* offeredIn(yield* besides, id))
        }),
        types: Effect.sync(() => [...types].map(([type, kind]) => ({ type, kind }))),
        say,
        listen: PubSub.subscribe(happening),
      })
    }),
  )
}
