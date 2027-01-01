import type { ReactNode } from "react"

/** Whether a slot has something to draw: what a condition leaves (`false`, `null`, "") does not. */
export const present = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== ""
