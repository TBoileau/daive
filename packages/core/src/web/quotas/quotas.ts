import { Atom } from "effect/reactivity"
import type { QuotaWindow } from "../../shared/quotas.ts"
import { coreClient } from "../client.ts"

/** How much of my plan is used, read again every five minutes while it is shown. */
export const quotasAtom = Atom.withRefresh(
  coreClient.query("ReadQuotas", undefined, { reactivityKeys: [] }),
  "5 minutes",
)

/** The limit the bar draws: the week, or the closest to its end when there is none. */
export const drawnOf = (windows: ReadonlyArray<QuotaWindow>): QuotaWindow | undefined =>
  windows.find(({ kind }) => kind === "week") ?? windows.toSorted((a, b) => b.used - a.used)[0]

const HOUR = 60 * 60 * 1000
const LENGTHS = { session: 5 * HOUR, week: 7 * 24 * HOUR, model: 7 * 24 * HOUR } as const

/** How far its time has gone, from 0 to 1; `undefined` when Claude does not say when it ends. */
export const elapsedOf = ({ kind, resetsAt }: QuotaWindow, now: number): number | undefined =>
  resetsAt === null ? undefined : Math.min(1, Math.max(0, 1 - (resetsAt - now) / LENGTHS[kind]))

/**
 * When a limit would be reached if I went on as I did since it started; `null` when it starts
 * again before, or when it is too soon to tell.
 */
export const reachedAt = (window: QuotaWindow, now: number): number | null => {
  const elapsed = elapsedOf(window, now)
  const { used, kind, resetsAt } = window
  if (elapsed === undefined || resetsAt === null || elapsed < 0.1 || used <= 0 || used >= 100) {
    return null
  }
  const at = now + (elapsed * LENGTHS[kind] * (100 - used)) / used
  return at < resetsAt ? at : null
}
