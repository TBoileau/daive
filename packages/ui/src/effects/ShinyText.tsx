import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"

export interface ShinyTextProps {
  readonly children: ReactNode
  /** Still text when false: the same words once the work is over. */
  readonly active?: boolean | undefined
  readonly className?: string | undefined
}

/** Words a light crosses while something is going on ("Thinking…"). Plain text otherwise. */
export const ShinyText = ({ children, active = true, className }: ShinyTextProps) => (
  <span
    className={cx(
      active
        ? "text-secondary motion-safe:animate-shine motion-safe:bg-[linear-gradient(100deg,var(--daive-text-secondary)_40%,var(--daive-accent-text)_50%,var(--daive-text-secondary)_60%)] motion-safe:bg-[length:200%_100%] motion-safe:bg-clip-text motion-safe:text-transparent"
        : "text-secondary",
      className,
    )}
  >
    {children}
  </span>
)
