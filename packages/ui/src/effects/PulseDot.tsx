import { cx } from "../internal/cx.ts"
import { TONE_DOT_BG } from "../primitives/tones.ts"
import type { Tone } from "../types.ts"

export interface PulseDotProps {
  readonly tone?: Tone | undefined
  readonly className?: string | undefined
}

/** A dot that calls from a corner (a new feature, a live stream). Decorative: words say the rest. */
export const PulseDot = ({ tone = "working", className }: PulseDotProps) => (
  <span aria-hidden className={cx("relative inline-flex size-2 shrink-0", className)}>
    <span
      className={cx(
        "absolute inset-0 animate-ping-soft rounded-full opacity-60",
        TONE_DOT_BG[tone],
      )}
    />
    <span className={cx("relative size-2 rounded-full", TONE_DOT_BG[tone])} />
  </span>
)
