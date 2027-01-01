import { Effect, Layer } from "effect"
import { type Action, Actions, Events, type Happened } from "../server/index.ts"

/** What a plugin offers to scripts and agents and what it says happened, for its tests. */
export const recordAutomation = () => {
  const actions = new Map<string, Action<unknown>>()
  const events: Array<Happened & { readonly event: string }> = []
  const layer = Layer.mergeAll(
    Layer.succeed(
      Actions,
      Actions.of({
        // Kept whatever its input is: a test gives each one what it takes.
        provide: (action) =>
          Effect.sync(() => void actions.set(action.name, action as unknown as Action<unknown>)),
      }),
    ),
    Layer.succeed(
      Events,
      Events.of({
        of: () => ({
          emit: (event, happened) => Effect.sync(() => void events.push({ event, ...happened })),
        }),
      }),
    ),
  )
  return { layer, actions, events }
}
