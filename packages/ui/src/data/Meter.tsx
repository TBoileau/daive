import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"

export interface MeterProps {
  readonly value: number
  readonly max: number
  readonly label: ReactNode
  /** The figures, in words: "4.2 GB of 10 GB". Said to screen readers too. */
  readonly valueText: string
  /** From this share on, amber; then red. 0.75 and 0.9 by default. */
  readonly warnAt?: number | undefined
  readonly dangerAt?: number | undefined
  /** Under the bar: when it resets, what happens once full. */
  readonly hint?: ReactNode
  readonly className?: string | undefined
}

/** How much of a limit is used: its name, its figures, a bar whose tone follows what is left. */
export const Meter = ({
  value,
  max,
  label,
  valueText,
  warnAt = 0.75,
  dangerAt = 0.9,
  hint,
  className,
}: MeterProps) => {
  const used = Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0
  const share = max > 0 ? used / max : 0
  const tone =
    share >= dangerAt ? "bg-danger-dot" : share >= warnAt ? "bg-warning-dot" : "bg-accent"
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-body font-medium text-primary">{label}</span>
        <span className="shrink-0 text-small text-secondary tabular-nums">{valueText}</span>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a `<meter>` cannot be drawn as the theme wants in every browser. */}
      <div
        role="meter"
        aria-label={typeof label === "string" ? label : valueText}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={used}
        aria-valuetext={valueText}
        className="h-2 overflow-hidden rounded-full bg-field-line"
      >
        <div
          className={cx(
            "h-full rounded-full transition-[width,background-color] duration-[600ms] ease-out",
            tone,
          )}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      {hint === undefined ? null : <p className="text-small text-secondary">{hint}</p>}
    </div>
  )
}
