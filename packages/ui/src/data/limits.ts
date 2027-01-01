/** How close a limit is to its end. */
export type LimitLevel = "fine" | "near" | "reached"

export const limitLevelOf = (share: number, warnAt = 0.75, dangerAt = 0.9): LimitLevel =>
  share >= dangerAt ? "reached" : share >= warnAt ? "near" : "fine"

export const LIMIT_LOOKS = {
  fine: { bar: "bg-accent", figure: "text-primary", ring: "accent" },
  near: { bar: "bg-warning-dot", figure: "text-warning", ring: "warning" },
  reached: { bar: "bg-danger-dot", figure: "text-danger", ring: "danger" },
} as const satisfies Record<LimitLevel, unknown>
