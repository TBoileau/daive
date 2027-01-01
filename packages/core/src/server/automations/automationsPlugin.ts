import { randomUUID } from "node:crypto"
import type { Text } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { Changes, Documents, defineServerPlugin, Settings } from "@daive/sdk/server"
import { Clock, Effect, Schema, Stream } from "effect"
import { type Automation, automations, Happening, type Trigger } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { Permission } from "../../shared/permission.ts"
import { isRule, placeRules, ToolRules } from "../../shared/toolRules.ts"
import type { ClaudeCode } from "../claude/ClaudeCode.ts"
import type { AutomationHub, Offered } from "./AutomationHub.ts"
import { makeRuns } from "./makeRuns.ts"

const HOUR = 60 * 60 * 1000

interface AutomationsParts {
  readonly hub: AutomationHub["Service"]
  readonly claude: ClaudeCode["Service"]
  /** What the files of the project declare now. */
  readonly read: Effect.Effect<{
    readonly automations: ReadonlyArray<Automation>
    readonly problems: ReadonlyArray<{ readonly file: string; readonly problem: Text }>
  }>
}

/** What starts the agents and the scripts, and what answers their pages. */
export const automationsPlugin = ({ hub, claude, read }: AutomationsParts) =>
  defineServerPlugin(automations, () =>
    automations.rpcs.toLayer(
      Effect.gen(function* () {
        const changes = yield* Changes
        const documents = yield* Documents
        const settings = (yield* Settings).of(automations)
        const events = yield* documents.open("events", Schema.Array(Happening), [])
        const permissions = yield* documents.open(
          "permissions",
          Schema.Record(Schema.String, Permission),
          {},
        )
        const rules = yield* documents.open("rules", ToolRules, {
          allow: [],
          ask: [],
          deny: [],
        })
        /** The digest of each automation I let start by itself, when I did. */
        const turnedOn = yield* documents.open(
          "turned-on",
          Schema.Record(Schema.String, Schema.String),
          {},
        )

        const permissionOf = ({ id, action }: Offered) =>
          Effect.map(
            permissions.get,
            (chosen) => chosen[id] ?? (action.effect === "read" ? "allow" : "ask"),
          )
        const permit = (actions: ReadonlyArray<string>, permission: Permission) =>
          permissions
            .update((all) => ({
              ...all,
              ...Object.fromEntries(actions.map((action) => [action, permission])),
            }))
            .pipe(Effect.andThen(changes.publish))
        const place = (placed: ReadonlyArray<string>, list: Permission | null) =>
          rules.update((all) => placeRules(all, placed, list)).pipe(Effect.andThen(changes.publish))
        const runs = yield* makeRuns({
          hub,
          claude,
          permissionOf,
          alwaysAct: (action) => Effect.orDie(permit([action], "allow")),
          rules: {
            get: rules.get,
            changes: rules.changes,
            allow: (added) => Effect.orDie(place(added, "allow")),
          },
          settings: settings.get,
        })

        const find = Effect.fnUntraced(function* (id: string) {
          const found = (yield* read).automations.find((one) => one.id === id)
          return found ?? (yield* Failure.of("This project has no such file any more."))
        })
        const triggerOf = (
          { id, on, digest, neverAlone }: Automation,
          digests: Readonly<Record<string, string>>,
        ): Trigger => {
          if (on === null) return "none"
          const known = digests[id]
          return known === undefined
            ? "off"
            : known === digest && neverAlone === null
              ? "on"
              : "changed"
        }
        const turnOff = (id: string) =>
          turnedOn.update(({ [id]: _, ...others }) => others).pipe(Effect.andThen(changes.publish))

        /** When each one started by itself, in the last hour. */
        const starts = new Map<string, ReadonlyArray<number>>()
        const startOn = Effect.fnUntraced(function* (event: Happening) {
          const digests = yield* turnedOn.get
          // Reading the files is the long part.
          if (Object.keys(digests).length === 0) return
          for (const automation of (yield* read).automations) {
            if (automation.on !== event.type || triggerOf(automation, digests) !== "on") continue
            const now = yield* Clock.currentTimeMillis
            const { startsAnHour } = yield* settings.get
            const recent = (starts.get(automation.id) ?? []).filter((at) => at > now - HOUR)
            if (recent.length < startsAnHour) {
              starts.set(automation.id, [...recent, now])
              yield* runs.start(automation, event)
            } else {
              starts.delete(automation.id)
              // Why comes first: it is never off without a reason to read.
              yield* runs.refuse(
                automation,
                event,
                AutomationsMessages.text("tooMany", { most: startsAnHour }),
              )
              yield* turnOff(automation.id)
            }
          }
        })
        yield* Stream.fromSubscription(yield* hub.listen).pipe(
          Stream.runForEach((happened) =>
            Effect.gen(function* () {
              const event = {
                id: randomUUID(),
                at: yield* Clock.currentTimeMillis,
                ...happened,
              }
              const { eventsKept } = yield* settings.get
              yield* events.update((all) => [event, ...all].slice(0, eventsKept))
              yield* changes.publish
              yield* startOn(event)
            }).pipe(
              Effect.catchCause((cause) =>
                Effect.logError(`Nothing started on ${happened.type}`, cause),
              ),
            ),
          ),
          Effect.forkScoped,
        )

        return {
          ListAutomations: Effect.fnUntraced(function* () {
            const found = yield* read
            const digests = yield* turnedOn.get
            return {
              problems: found.problems,
              automations: found.automations.map((automation) => ({
                ...automation,
                trigger: triggerOf(automation, digests),
              })),
            }
          }),
          StartAutomation: ({ id }) =>
            Effect.flatMap(find(id), (automation) => runs.start(automation, null)),
          TurnOn: Effect.fnUntraced(function* ({ id, digest }) {
            const automation = yield* find(id)
            if (automation.digest !== digest) {
              return yield* Failure.of("Its file just changed: read it again first.")
            }
            if (automation.neverAlone !== null) {
              return yield* new Failure({ reason: automation.neverAlone })
            }
            yield* turnedOn.update((all) => ({ ...all, [id]: digest }))
            yield* changes.publish
          }),
          TurnOff: ({ id }) => turnOff(id),
          ListRuns: () => runs.all,
          ReadRun: ({ id }) => runs.find(id),
          StopRun: ({ id }) => runs.stop(id),
          AnswerRun: ({ entry, answer }) => runs.answer(entry, answer),
          ListActions: () =>
            Effect.flatMap(hub.actions, (all) =>
              Effect.forEach(all, (offered) =>
                Effect.map(permissionOf(offered), (permission) => ({
                  id: offered.id,
                  title: offered.action.title,
                  help: offered.action.help,
                  effect: offered.action.effect,
                  permission,
                })),
              ),
            ),
          SetPermission: Effect.fnUntraced(function* ({ actions, permission }) {
            yield* Effect.forEach(actions, hub.action)
            yield* permit(actions, permission)
          }),
          ListToolRules: () => rules.get,
          PlaceToolRules: ({ rules: given, list }) => {
            const placed = given.map((rule) => rule.trim())
            const wrong = placed.find((rule) => !isRule(rule))
            return wrong === undefined
              ? place(placed, list)
              : Effect.fail(Failure.of(`"${wrong}" is not a rule: write Tool or Tool(what).`))
          },
          ListEvents: () => Effect.all({ events: events.get, types: hub.types }),
        }
      }),
    ),
  )
