import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"
import { LIMIT_LOOKS, limitLevelOf } from "./limits.ts"

export interface MeterProps {
  readonly value: number
  readonly max: number
  readonly label: ReactNode
  /** The figures, in words: "4.2 GB of 10 GB". Said to screen readers too. */
  readonly valueText: string
  /** From this share on, amber; then red. 0.75 and 0.9 by default. */
  readonly warnAt?: number | undefined
  readonly dangerAt?: number | undefined
  /** Shown large, in the tone of the bar, instead of `valueText`: "62%". */
  readonly figure?: string | undefined
  /** A mark on the bar, to compare with what is used: how far its time has gone. */
  readonly mark?: { readonly share: number; readonly label: string } | undefined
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
  warnAt,
  dangerAt,
  figure,
  mark,
  hint,
  className,
}: MeterProps) => {
  const used = Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0
  const share = max > 0 ? used / max : 0
  const look = LIMIT_LOOKS[limitLevelOf(share, warnAt, dangerAt)]
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-body font-medium text-primary">{label}</span>
        {figure === undefined ? (
          <span className="shrink-0 text-small text-secondary tabular-nums">{valueText}</span>
        ) : (
          <span
            aria-hidden
            className={cx("shrink-0 text-title font-semibold tabular-nums", look.figure)}
          >
            {figure}
          </span>
        )}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a `<meter>` cannot be drawn as the theme wants in every browser. */}
      <div
        role="meter"
        aria-label={typeof label === "string" ? label : valueText}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={used}
        aria-valuetext={valueText}
        className="relative h-2 rounded-full bg-field-line"
      >
        <div
          className={cx(
            "h-full rounded-full transition-[width,background-color] duration-[600ms] ease-out",
            look.bar,
          )}
          style={{ width: `${share * 100}%` }}
        />
        {mark === undefined ? null : (
          <span
            aria-hidden
            title={mark.label}
            className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-control"
            style={{ left: `${Math.min(1, Math.max(0, mark.share)) * 100}%` }}
          />
        )}
      </div>
      {hint === undefined ? null : <p className="text-small text-secondary">{hint}</p>}
    </div>
  )
}
