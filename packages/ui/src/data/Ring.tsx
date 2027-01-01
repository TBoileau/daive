import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"

const TONES = {
  accent: "text-accent",
  success: "text-success-dot",
  warning: "text-warning-dot",
  waiting: "text-waiting-dot",
  danger: "text-danger-dot",
  current: "",
} as const

export interface RingProps {
  /** From 0 to 1; more is drawn full. */
  readonly share: number
  /** What it measures, in words: "62% of the quota". */
  readonly label: string
  readonly tone?: keyof typeof TONES | undefined
  /** Of the stroke, in 40ths of its size. */
  readonly thickness?: number | undefined
  /** In the middle, on a ring of 40 px and more. */
  readonly children?: ReactNode
  /** Its size, as a utility (`size-4` by default). */
  readonly className?: string | undefined
}

/** A share as a ring: a quota, a progress in little room, a score with its number inside. */
export const Ring = ({
  share,
  label,
  tone = "accent",
  thickness = 5,
  children,
  className = "size-4",
}: RingProps) => {
  const kept = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0))
  const circle = { cx: 20, cy: 20, r: 20 - thickness / 2, fill: "none", strokeWidth: thickness }
  return (
    <span
      role="img"
      aria-label={label}
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center",
        TONES[tone],
        className,
      )}
    >
      <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90">
        <circle {...circle} className="stroke-field-line" />
        {kept === 0 ? null : (
          <circle
            {...circle}
            stroke="currentColor"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${kept} 1`}
            className="transition-[stroke-dasharray] duration-[600ms] ease-out"
          />
        )}
      </svg>
      {children === undefined ? null : (
        <span aria-hidden className="relative font-semibold text-primary tabular-nums">
          {children}
        </span>
      )}
    </span>
  )
}
