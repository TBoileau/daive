import { Effect, Semaphore } from "effect"
import { type KeptQuotas, QUOTAS_KEPT } from "../claude/keptQuotas.ts"

/** How much of the 5-hour limit a space used, and when that one ends. */
export interface Spent {
  readonly used: number
  readonly resetsAt: number | null
}

/** Two reads of one window do not always say it ends at the same second. */
const SAME = 60_000
export const isSameWindow = (a: number | null, b: number | null) =>
  Math.abs((a ?? 0) - (b ?? 0)) < SAME

/**
 * Shares the 5-hour limit between what used it. Claude only says how much of it is used in all:
 * what it went up by is of each in the proportion of what it cost.
 */
export const makeSpending = Effect.fn("makeSpending")(function* ({
  quotas,
  add,
}: {
  readonly quotas: KeptQuotas
  /** Adds to what a space used in the window that ends at `resetsAt`. */
  readonly add: (space: string, used: number, resetsAt: number | null) => Effect.Effect<void>
}) {
  const turn = yield* Semaphore.make(1)
  let costs = new Map<string | null, number>()
  let last: (Spent & { readonly readAt: number }) | null = null
  /** Shares what was used since the last time, when Claude says something new. */
  const settle = Effect.gen(function* () {
    const { windows, readAt } = yield* quotas
    const now = windows.find(({ kind }) => kind === "session")
    if (now === undefined || readAt === last?.readAt) return
    const before = last
    last = { used: now.used, resetsAt: now.resetsAt, readAt }
    // What was used before Daive looked is of nobody here.
    if (before === null) return
    const went = isSameWindow(before.resetsAt, now.resetsAt) ? now.used - before.used : now.used
    const total = [...costs.values()].reduce((sum, cost) => sum + cost, 0)
    const shared = costs
    if (total === 0) return
    costs = new Map()
    for (const [space, cost] of shared) {
      if (space !== null) yield* add(space, (Math.max(0, went) * cost) / total, now.resetsAt)
    }
  }).pipe(
    // With an API key there is no such limit, and a failed read is made again the next time.
    Effect.catch(() => Effect.void),
    turn.withPermit,
  )
  // The last turn of a space is counted too: nothing else would ask after it.
  yield* Effect.suspend(() => (costs.size === 0 ? Effect.void : settle)).pipe(
    Effect.delay(QUOTAS_KEPT),
    Effect.forever,
    Effect.forkScoped,
  )
  return {
    settle,
    charge: (space: string | null, cost: number) =>
      Effect.sync(() => void costs.set(space, (costs.get(space) ?? 0) + cost)),
  }
})
export type Spending = Effect.Success<ReturnType<typeof makeSpending>>
