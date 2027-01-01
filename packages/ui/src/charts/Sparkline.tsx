import { useId } from "react"
import { cx } from "../internal/cx.ts"

const TONES = {
  accent: "text-chart-1",
  success: "text-success-dot",
  danger: "text-danger-dot",
  neutral: "text-neutral-dot",
} as const

export interface SparklineProps {
  /** At least two, oldest first. */
  readonly values: ReadonlyArray<number>
  /** What it shows, in words: "Builds per day, up from 4 to 12". */
  readonly label: string
  readonly tone?: keyof typeof TONES | undefined
  /** Its size, as utilities (`h-8 w-24` by default). */
  readonly className?: string | undefined
}

const W = 100
const H = 32
const PAD = 3

/** The line's points in a 100 × 32 box, a flat series in its middle. */
export const sparkPoints = (
  values: ReadonlyArray<number>,
): ReadonlyArray<readonly [number, number]> => {
  const low = Math.min(...values)
  const span = Math.max(...values) - low
  return values.map((value, index) => [
    values.length === 1 ? W : (index / (values.length - 1)) * W,
    span === 0 ? H / 2 : H - PAD - ((value - low) / span) * (H - 2 * PAD),
  ])
}

/** A trend at the size of a word, beside the figure it explains: no axis, no point to read. */
export const Sparkline = ({ values, label, tone = "accent", className }: SparklineProps) => {
  const id = useId()
  const points = sparkPoints(values)
  const line = points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x} ${y}`).join("")
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={cx("shrink-0 overflow-visible", TONES[tone], className ?? "h-8 w-24")}
    >
      {values.length < 2 ? null : (
        <>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity={0.25} />
              <stop offset="1" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={`${line}L${W} ${H}L0 ${H}Z`} fill={`url(#${id})`} />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  )
}
