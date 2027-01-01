import { useEffect, useRef, useState } from "react"
import { cx } from "../internal/cx.ts"
import { useFormatters } from "../internal/i18n.tsx"
import { useReducedMotion } from "../internal/useReducedMotion.ts"

export interface NumberTickerProps {
  readonly value: number
  /** Writes the number; the reader's locale by default. Steps are rounded to `decimals`. */
  readonly format?: ((value: number) => string) | undefined
  readonly decimals?: number | undefined
  readonly durationMs?: number | undefined
  /** Counts up from zero the first time it shows, instead of showing the value at once. */
  readonly fromZero?: boolean | undefined
  readonly className?: string | undefined
}

/** Ease-out quint: fast, then it settles. */
const ease = (t: number) => 1 - (1 - t) ** 5

/**
 * A number that runs to its new value. Screen readers get the value itself, once; under reduced
 * motion it changes at once.
 */
export const NumberTicker = ({
  value,
  format,
  decimals = 0,
  durationMs = 700,
  fromZero = false,
  className,
}: NumberTickerProps) => {
  const f = useFormatters()
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(fromZero && !reduced ? 0 : value)
  const from = useRef(shown)
  from.current = shown
  useEffect(() => {
    const start = from.current
    if (start === value) return
    if (reduced) {
      setShown(value)
      return
    }
    const began = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, Math.max(0, (now - began) / durationMs))
      setShown(progress === 1 ? value : start + (value - start) * ease(progress))
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value, durationMs, reduced])
  const write = format ?? ((n: number) => f.number(n))
  const rounded = shown === value ? value : Number(shown.toFixed(decimals))
  return (
    <span className={cx("tabular-nums", className)}>
      <span aria-hidden>{write(rounded)}</span>
      <span className="sr-only">{write(value)}</span>
    </span>
  )
}
