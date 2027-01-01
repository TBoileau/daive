import { cx } from "../internal/cx.ts"

export interface DrawnCheckProps {
  /** What succeeded, for screen readers; decorative without it. */
  readonly label?: string | undefined
  /** Its size, as a utility (`size-10` by default). */
  readonly className?: string | undefined
}

/** A check that draws itself in its circle: the end of something that took a while. */
export const DrawnCheck = ({ label, className }: DrawnCheckProps) => (
  // biome-ignore lint/a11y/noSvgWithoutTitle: named by its label, hidden without one.
  <svg
    viewBox="0 0 40 40"
    fill="none"
    strokeWidth={3}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...(label === undefined ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    className={cx("shrink-0 stroke-success-dot", className ?? "size-10")}
  >
    <circle
      cx={20}
      cy={20}
      r={17}
      pathLength={1}
      strokeDasharray="1"
      className="-rotate-90 animate-draw origin-center fill-success-soft"
    />
    <path
      d="M12.5 20.5 18 26l10-11.5"
      pathLength={1}
      strokeDasharray="1"
      className="animate-draw [animation-delay:300ms]"
    />
  </svg>
)
