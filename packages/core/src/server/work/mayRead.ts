import { Failure } from "@daive/sdk/plugin"
import { Effect } from "effect"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { AutomationHub } from "../automations/AutomationHub.ts"
import { Caller } from "../automations/Caller.ts"
import type { Permissions } from "../automations/makePermissions.ts"

/**
 * Lets through what Claude reads of a plugin, or of one of its stores, unless the person never lets
 * it: `issues.issues` is of `issues`. A page reads all.
 */
export const makeMayRead = (hub: AutomationHub["Service"], permissions: Permissions) =>
  Effect.fnUntraced(function* (of: string, how: "list" | "read") {
    if ((yield* Caller) === null) return
    const [plugin] = of.split(".")
    const offered = yield* Effect.orElseSucceed(hub.action(`${plugin}.${how}`), () => null)
    if (offered !== null && (yield* permissions.of(offered)) === "deny") {
      return yield* new Failure({ reason: AutomationsMessages.text("neverAllowed") })
    }
  })
export type MayRead = ReturnType<typeof makeMayRead>
