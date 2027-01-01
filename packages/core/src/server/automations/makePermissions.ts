import { Failure } from "@daive/sdk/plugin"
import { Changes, Documents } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import { Permission } from "../../shared/permission.ts"
import { isRule, placeRules, ToolRules } from "../../shared/toolRules.ts"
import type { Offered } from "./AutomationHub.ts"

/** What I allow of the actions of the plugins and of the tools of Claude Code, in runs and sessions. */
export const makePermissions = Effect.fn("makePermissions")(function* () {
  const changes = yield* Changes
  const documents = yield* Documents
  const chosen = yield* documents.open("permissions", Schema.Record(Schema.String, Permission), {})
  /** Of those a file of the project makes: the one that was allowed. */
  const marks = yield* documents.open("permitted", Schema.Record(Schema.String, Schema.String), {})
  const rules = yield* documents.open("rules", ToolRules, { allow: [], ask: [], deny: [] })

  return {
    rules: { get: rules.get, changes: rules.changes },
    /** Whether I said never to what this starts, under any name it had as a tool. */
    isNever: (starts: string) => Effect.map(chosen.get, (all) => all[starts] === "deny"),
    of: Effect.fnUntraced(function* ({ id, action, digest, starts = id }: Offered) {
      const all = yield* chosen.get
      const said = all[starts] === "deny" ? "deny" : all[id]
      if (digest === undefined) return said ?? (action.effect === "read" ? "allow" : "ask")
      // Its own file says what it changes: that is no reason to trust it.
      return said === "allow" && (yield* marks.get)[id] !== digest ? "ask" : (said ?? "ask")
    }),
    permit: Effect.fnUntraced(function* (actions: ReadonlyArray<Offered>, permission: Permission) {
      const made = actions.flatMap(({ id, digest }) =>
        digest === undefined ? [] : [[id, digest] as const],
      )
      if (made.length > 0) {
        yield* marks.update((all) => ({ ...all, ...Object.fromEntries(made) }))
      }
      yield* chosen.update((all) => ({
        ...all,
        ...Object.fromEntries(
          actions.flatMap(({ id, starts = id }) => [
            [id, permission],
            [starts, permission],
          ]),
        ),
      }))
      yield* changes.publish
    }),
    /** Puts rules in a list, out of the others; `null` forgets them. */
    place: (given: ReadonlyArray<string>, list: Permission | null) => {
      const placed = given.map((rule) => rule.trim())
      const wrong = placed.find((rule) => !isRule(rule))
      return wrong === undefined
        ? rules.update((all) => placeRules(all, placed, list)).pipe(Effect.andThen(changes.publish))
        : Effect.fail(Failure.of(`"${wrong}" is not a rule: write Tool or Tool(what).`))
    },
  }
})
export type Permissions = Effect.Success<ReturnType<typeof makePermissions>>
