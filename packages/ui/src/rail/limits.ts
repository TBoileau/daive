/** How close a limit is to its end: the same shares as a `Meter`. */
export type LimitLevel = "fine" | "near" | "reached"

export const limitLevelOf = (share: number): LimitLevel =>
  share >= 0.9 ? "reached" : share >= 0.75 ? "near" : "fine"
