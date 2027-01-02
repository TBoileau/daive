import { Clock, Effect, Exit } from "effect"
import type { ClaudeCode } from "./ClaudeCode.ts"

/** How long what was read is good for. */
export const QUOTAS_KEPT = "4 minutes"

/**
 * How much of each limit is used. Each read starts a process: one serves all that ask again. A
 * failed one is tried again when asked.
 */
export const keptQuotas = (claude: ClaudeCode["Service"]) =>
  Effect.map(
    Effect.cachedInvalidateWithTTL(
      Effect.zip(claude.quotas, Clock.currentTimeMillis).pipe(
        Effect.map(([windows, readAt]) => ({ windows, readAt })),
      ),
      (exit) => (Exit.isSuccess(exit) ? QUOTAS_KEPT : 0),
    ),
    ([quotas]) => quotas,
  )
export type KeptQuotas = Effect.Success<ReturnType<typeof keptQuotas>>
