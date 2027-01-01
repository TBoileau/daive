import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"

const INTENSITIES = { soft: "opacity-50 dark:opacity-40", strong: "opacity-90 dark:opacity-70" }

// Gradients that fade by themselves: a blur would be computed again at each frame.
const LIGHT = "absolute animate-drift rounded-full bg-radial from-(--light) to-transparent to-70%"

export interface AuroraProps {
  /** `soft` (default) behind text; `strong` for a welcome screen. */
  readonly intensity?: keyof typeof INTENSITIES | undefined
  readonly children?: ReactNode
  readonly className?: string | undefined
}

/**
 * Slow colored lights behind its content, for a place seen once: a welcome, an empty product, a
 * sign-in. They stay still under reduced motion. Never behind something one reads at length.
 */
export const Aurora = ({ intensity = "soft", children, className }: AuroraProps) => (
  <div className={cx("relative isolate overflow-hidden", className)}>
    <div
      aria-hidden
      className={cx("pointer-events-none absolute inset-0 -z-10", INTENSITIES[intensity])}
    >
      <span
        className={cx(
          LIGHT,
          "-top-1/2 -left-[10%] h-[130%] w-3/4 [--light:color-mix(in_oklab,var(--color-brand-from)_38%,transparent)]",
        )}
      />
      <span
        className={cx(
          LIGHT,
          "-top-1/3 -right-[15%] h-[120%] w-2/3 [--light:color-mix(in_oklab,var(--color-info-dot)_32%,transparent)] [animation-delay:-6s] [animation-direction:alternate-reverse]",
        )}
      />
      <span
        className={cx(
          LIGHT,
          "-bottom-2/3 left-1/5 h-[120%] w-2/3 [--light:color-mix(in_oklab,var(--color-tint-fuchsia-fg)_26%,transparent)] [animation-delay:-11s]",
        )}
      />
    </div>
    {children}
  </div>
)
