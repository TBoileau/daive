import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"
import { TONE_PILL } from "../primitives/tones.ts"
import type { LucideIcon, Tone } from "../types.ts"

export interface TimelineItem {
  readonly key: string
  readonly icon?: LucideIcon | undefined
  readonly tone?: Tone | undefined
  readonly title: ReactNode
  /** A `RelativeTime`, a clock time. */
  readonly time?: ReactNode
  /** Under the title: what was said, a diff's size. */
  readonly children?: ReactNode
}

export interface TimelineProps {
  /** In the order to read them. */
  readonly items: ReadonlyArray<TimelineItem>
  readonly "aria-label": string
  readonly className?: string | undefined
}

/** What happened, one thing under the other, along a line. */
export const Timeline = ({ items, className, ...aria }: TimelineProps) => (
  <ol aria-label={aria["aria-label"]} className={cx("flex flex-col", className)}>
    {items.map(({ key, icon: Icon, tone = "neutral", title, time, children }, index) => (
      <li key={key} className="relative flex gap-3 pb-5 last:pb-0">
        {index === items.length - 1 ? null : (
          <span
            aria-hidden
            className="absolute top-7 bottom-1 left-3 w-px -translate-x-1/2 bg-default"
          />
        )}
        <span
          aria-hidden
          className={cx(
            "relative flex size-6 shrink-0 items-center justify-center rounded-full ring-1 ring-inset",
            TONE_PILL[tone],
          )}
        >
          {Icon ? (
            <Icon className="size-3.5" />
          ) : (
            <span className="size-1.5 rounded-full bg-current" />
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="min-w-0 text-body text-primary">{title}</span>
            {time === undefined ? null : (
              <span className="text-small text-tertiary tabular-nums">{time}</span>
            )}
          </div>
          {children === undefined ? null : (
            <div className="text-body text-secondary">{children}</div>
          )}
        </div>
      </li>
    ))}
  </ol>
)
