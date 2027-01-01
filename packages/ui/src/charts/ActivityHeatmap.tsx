import { type KeyboardEvent, useRef, useState } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useFormatters, useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"

const LEVELS = [
  "bg-sunken ring-1 ring-default/60 ring-inset",
  "bg-chart-1/25",
  "bg-chart-1/50",
  "bg-chart-1/75",
  "bg-chart-1",
] as const

export interface ActivityDay {
  /** `YYYY-MM-DD`. */
  readonly day: string
  readonly count: number
}

export interface ActivityHeatmapProps {
  /** Every day of the period, in order, days without anything included. */
  readonly days: ReadonlyArray<ActivityDay>
  readonly "aria-label": string
  /** Words of a day: "12 commits on Jul 3". */
  readonly describe?: ((day: ActivityDay) => string) | undefined
  readonly onSelect?: ((day: ActivityDay) => void) | undefined
  readonly className?: string | undefined
}

const asDate = (day: string) => new Date(`${day}T12:00:00Z`)

/** From 0 (nothing) to 4, by quarters of the busiest day. */
export const activityLevel = (count: number, most: number): number =>
  count <= 0 || most <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((count / most) * 4)))

/**
 * A square a day, a column a week, Monday on top: when things happened over months. One tab stop;
 * the arrows go from day to day, and the line under it says the day one is on.
 */
export const ActivityHeatmap = ({
  days,
  describe,
  onSelect,
  className,
  ...aria
}: ActivityHeatmapProps) => {
  const t = useT(ComponentsMessages)
  const f = useFormatters()
  const grid = useRef<HTMLDivElement | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  // Where the keys are, kept when the focus leaves.
  const [at, setAt] = useState<number | null>(null)
  const [inside, setInside] = useState(false)
  const most = Math.max(0, ...days.map((day) => day.count))
  const first = days[0]
  // Monday is row 0.
  const lead = first === undefined ? 0 : (asDate(first.day).getUTCDay() + 6) % 7
  const words = (day: ActivityDay) =>
    describe?.(day) ?? t("heatmapCell", { count: day.count, day: f.calendarDay(day.day) })
  const stop = Math.min(at ?? days.length - 1, days.length - 1)
  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key]
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? days.length - 1
          : by === undefined
            ? null
            : stop + by
    if (next === null) return
    event.preventDefault()
    if (next < 0 || next >= days.length) return
    setAt(next)
    grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus()
  }
  const shown = days[hovered ?? (inside ? stop : -1)]
  return (
    <div className={cx("flex w-fit max-w-full flex-col gap-2", className)}>
      {/* biome-ignore lint/a11y/useSemanticElements: a grid of days, not a form's fieldset. */}
      <div
        ref={grid}
        role="group"
        aria-label={aria["aria-label"]}
        onKeyDown={onKeyDown}
        onPointerLeave={() => setHovered(null)}
        onBlur={() => setInside(false)}
        className="grid grid-flow-col grid-rows-7 gap-[3px] overflow-x-auto p-1"
      >
        {days.map((day, index) => (
          <button
            key={day.day}
            type="button"
            data-day={index}
            tabIndex={index === stop ? 0 : -1}
            aria-label={words(day)}
            onFocus={() => {
              setAt(index)
              setInside(true)
            }}
            onPointerEnter={() => setHovered(index)}
            onClick={() => onSelect?.(day)}
            style={index === 0 ? { gridRowStart: lead + 1 } : undefined}
            className={cx(
              "size-[11px] rounded-[3px] transition-[scale] duration-fast hover:scale-125",
              onSelect === undefined && "cursor-default",
              LEVELS[activityLevel(day.count, most)],
              focusRing,
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-4 px-1 text-caption text-tertiary">
        <span aria-hidden className="min-w-0 truncate">
          {shown === undefined ? "\u00a0" : words(shown)}
        </span>
        <span aria-hidden className="flex shrink-0 items-center gap-1">
          {t("heatmapLess")}
          {LEVELS.map((level) => (
            <span key={level} className={cx("size-[11px] rounded-[3px]", level)} />
          ))}
          {t("heatmapMore")}
        </span>
      </div>
    </div>
  )
}
