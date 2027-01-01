import { Atom } from "effect/reactivity"
import type { QuotaWindow } from "../../shared/quotas.ts"
import { coreClient } from "../client.ts"

/** How much of my plan is used, read again every five minutes while it is shown. */
export const quotasAtom = Atom.withRefresh(
  coreClient.query("ReadQuotas", undefined, { reactivityKeys: [] }),
  "5 minutes",
)

/** The limit to watch at a glance: the one closest to its end. */
export const closestOf = (windows: ReadonlyArray<QuotaWindow>): QuotaWindow | undefined =>
  windows.toSorted((a, b) => b.used - a.used)[0]

/** From which share a limit deserves attention, then alarm. */
const WARN_AT = 0.75
const DANGER_AT = 0.9

export const toneOf = ({ used }: QuotaWindow) =>
  used >= DANGER_AT * 100 ? "danger" : used >= WARN_AT * 100 ? "warning" : "accent"
