import { defineServerPlugin } from "@daive/sdk/server"
import { Effect } from "effect"
import { automations } from "../../shared/automations.ts"
import { type AutomationHub, type Offered, offeredIn } from "./AutomationHub.ts"
import type { EventsOf } from "./makeEvents.ts"
import type { Hooks } from "./makeHooks.ts"
import type { Permissions } from "./makePermissions.ts"
import type { Runs } from "./makeRuns.ts"

interface AutomationsParts {
  readonly hub: AutomationHub["Service"]
  readonly permissions: Permissions
  readonly runs: Runs
  readonly events: EventsOf
  readonly hooks: Hooks
  /** What is permitted besides the actions: what a session starts. */
  readonly also: Effect.Effect<ReadonlyArray<Offered>>
}

/** What answers the pages of the runs, the hooks, the events and the permissions. */
export const automationsPlugin = ({
  hub,
  permissions,
  runs,
  events,
  hooks,
  also,
}: AutomationsParts) => {
  const offered = Effect.zipWith(hub.actions, also, (actions, more) => [...actions, ...more])
  return defineServerPlugin(automations, () =>
    automations.rpcs.toLayer({
      ListHooks: () => hooks.list,
      SaveHook: ({ id, was, hook }) => hooks.save(id, was, hook),
      RemoveHook: ({ id }) => hooks.remove(id),
      TurnHookOn: ({ id, digest }) => hooks.turnOn(id, digest),
      TurnHookOff: ({ id }) => hooks.turnOff(id),
      ListRuns: () => runs.all,
      ReadRun: ({ id }) => runs.find(id),
      StopRun: ({ id }) => runs.stop(id),
      AnswerRun: ({ entry, answer }) => runs.answer(entry, answer),
      ListActions: () =>
        Effect.flatMap(offered, (all) =>
          Effect.forEach(all, (offered) =>
            Effect.map(permissions.of(offered), (permission) => ({
              id: offered.id,
              title: offered.action.title,
              help: offered.action.help,
              effect: offered.action.effect,
              permission,
            })),
          ),
        ),
      SetPermission: Effect.fnUntraced(function* ({ actions, permission }) {
        const all = yield* offered
        const named = yield* Effect.forEach(actions, (id) => offeredIn(all, id))
        yield* permissions.permit(named, permission)
      }),
      ListToolRules: () => permissions.rules.get,
      PlaceToolRules: ({ rules, list }) => permissions.place(rules, list),
      ListEvents: () =>
        Effect.gen(function* () {
          const { custom, problems } = yield* events.custom
          return { events: yield* events.last, types: yield* events.types, custom, problems }
        }),
      SaveEvent: ({ name, event, was }) => events.save(name, event, was),
      RemoveEvent: ({ name }) => events.remove(name),
      EmitEvent: ({ name, data }) => events.emit(name, data),
    }),
  )
}
