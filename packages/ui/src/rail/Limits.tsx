import { type ReactNode, type Ref, useId } from "react"
import { Ring } from "../data/Ring.tsx"
import { cx, focusRing } from "../internal/cx.ts"
import { useFormatters, useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { Badge } from "../primitives/Badge.tsx"
import type { LucideIcon } from "../types.ts"
import { type LimitLevel, limitLevelOf } from "./limits.ts"
import { RailButton, type RailButtonProps } from "./RailButton.tsx"

const BARS: Readonly<Record<LimitLevel, string>> = {
  fine: "bg-accent",
  near: "bg-warning-dot",
  reached: "bg-danger-dot",
}
const NUMBERS: Readonly<Record<LimitLevel, string>> = {
  fine: "text-primary",
  near: "text-warning",
  reached: "text-danger",
}
const RINGS = { fine: "accent", near: "warning", reached: "danger" } as const

export interface LimitButtonProps
  extends Omit<RailButtonProps, "icon" | "look" | "count" | "mark"> {
  /** The share drawn, from 0 to 1; `null` while it is not known. */
  readonly share: number | null
  /** The most used of the limits it does not draw: a dot says when one is near its end. */
  readonly others?: number | undefined
  /** In place of the number: what starts alone is held. */
  readonly icon?: LucideIcon | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

/** What is used of a plan, as a ring with its number: the trigger of a `LimitsPanel`. */
export const LimitButton = ({
  share,
  others = 0,
  icon: Icon,
  label,
  ...props
}: LimitButtonProps) => {
  const t = useT(ComponentsMessages)
  const f = useFormatters()
  const level = limitLevelOf(share ?? 0)
  const hidden = limitLevelOf(others)
  const said = share === null ? label : `${label}, ${t("limitUsed", { share: f.percent(share) })}`
  return (
    <RailButton {...props} label={said}>
      <span aria-hidden className="relative flex">
        <Ring share={share ?? 0} label="" tone={RINGS[level]} thickness={4} className="size-8">
          {Icon === undefined ? (
            <span className="text-[10px]">{share === null ? "" : Math.round(share * 100)}</span>
          ) : (
            <Icon className="size-3.5" />
          )}
        </Ring>
        {hidden === "fine" ? null : (
          <span
            className={cx(
              "absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-canvas",
              BARS[hidden],
            )}
          />
        )}
      </span>
    </RailButton>
  )
}

export interface LimitWindow {
  readonly key: string
  readonly label: string
  /** What is used, from 0 to 1. */
  readonly share: number
  /** How far its time has gone, from 0 to 1: a mark on the bar, to compare with what is used. */
  readonly elapsed?: number | undefined
  /** When it starts again: "Resets in 2 h 10". */
  readonly resets?: ReactNode
}

export interface LimitSpender {
  readonly key: string
  readonly label: string
  /** What it is, quiet: "Agent". */
  readonly kind?: string | undefined
  /** Its part of what was spent, from 0 to 1. */
  readonly share: number
  readonly href?: string | undefined
}

export interface LimitsPanelProps {
  readonly title: string
  /** "Max 20x". */
  readonly plan?: string | undefined
  readonly windows: ReadonlyArray<LimitWindow>
  /** Where the pace leads: "At this pace, reached at 16:40". */
  readonly note?: ReactNode
  readonly spendersTitle?: string | undefined
  readonly spenders?: ReadonlyArray<LimitSpender> | undefined
  /** At the bottom: hold what starts alone, a link to the settings. */
  readonly actions?: ReactNode
  readonly className?: string | undefined
}

/** What is used of a plan, limit by limit, and by whom. Inside a `Popover`, or on a page. */
export const LimitsPanel = ({
  title,
  plan,
  windows,
  note,
  spendersTitle,
  spenders = [],
  actions,
  className,
}: LimitsPanelProps) => {
  const f = useFormatters()
  const spendId = useId()
  return (
    <div className={cx("flex flex-col", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-3">
        <h2 className="min-w-0 truncate text-heading text-primary">{title}</h2>
        {plan === undefined ? null : <Badge tone="accent">{plan}</Badge>}
      </div>
      <ul className="flex flex-col gap-4 px-4 pb-4">
        {windows.map((window) => (
          <Window key={window.key} window={window} />
        ))}
      </ul>
      {present(note) ? (
        <p className="mx-4 mb-4 rounded-lg bg-sunken px-3 py-2 text-small text-secondary">{note}</p>
      ) : null}
      {spenders.length === 0 ? null : (
        <section
          aria-labelledby={spendersTitle === undefined ? undefined : spendId}
          className="flex flex-col gap-1 border-t border-subtle px-2 py-3"
        >
          {spendersTitle === undefined ? null : (
            <h3 id={spendId} className="px-2 pb-1 text-caption font-medium text-tertiary">
              {spendersTitle}
            </h3>
          )}
          <ul className="flex flex-col">
            {spenders.map((spender) => (
              <Spender key={spender.key} spender={spender} share={f.percent(spender.share)} />
            ))}
          </ul>
        </section>
      )}
      {present(actions) ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle px-4 py-3">
          {actions}
        </div>
      ) : null}
    </div>
  )
}

const Window = ({ window }: { readonly window: LimitWindow }) => {
  const t = useT(ComponentsMessages)
  const f = useFormatters()
  const share = Math.min(1, Math.max(0, window.share))
  const level = limitLevelOf(share)
  const elapsed =
    window.elapsed === undefined ? null : Math.min(1, Math.max(0, window.elapsed)) * 100
  const used = f.percent(share)
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-body text-secondary">{window.label}</span>
        <span
          aria-hidden
          className={cx("shrink-0 text-title font-semibold tabular-nums", NUMBERS[level])}
        >
          {used}
        </span>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a `<meter>` cannot be drawn as the theme wants in every browser. */}
      <div
        role="meter"
        aria-label={window.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={t("limitUsed", { share: used })}
        className="relative h-1.5 rounded-full bg-field-line"
      >
        <div
          className={cx(
            "h-full rounded-full transition-[width,background-color] duration-[600ms] ease-out",
            BARS[level],
          )}
          style={{ width: `${share * 100}%` }}
        />
        {elapsed === null ? null : (
          <span
            aria-hidden
            title={t("limitElapsed")}
            className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-control"
            style={{ left: `${elapsed}%` }}
          />
        )}
      </div>
      {present(window.resets) ? <p className="text-small text-tertiary">{window.resets}</p> : null}
    </li>
  )
}

const Spender = ({
  spender,
  share,
}: {
  readonly spender: LimitSpender
  readonly share: string
}) => {
  const line = (
    <>
      <span className="min-w-0 flex-1 truncate text-primary">
        {spender.label}
        {spender.kind === undefined ? null : (
          <span className="text-tertiary"> · {spender.kind}</span>
        )}
      </span>
      <span aria-hidden className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-field-line">
        <span
          className="block h-full rounded-full bg-accent"
          style={{ width: `${Math.min(1, Math.max(0, spender.share)) * 100}%` }}
        />
      </span>
      <span className="w-9 shrink-0 text-right text-secondary tabular-nums">{share}</span>
    </>
  )
  const look = "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-small"
  return (
    <li>
      {spender.href === undefined ? (
        <div className={look}>{line}</div>
      ) : (
        <a
          href={spender.href}
          className={cx(look, "transition-colors duration-fast hover:bg-hover", focusRing)}
        >
          {line}
        </a>
      )}
    </li>
  )
}
