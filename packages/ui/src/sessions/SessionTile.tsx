import { Maximize2, Minimize2 } from "lucide-react"
import { type ReactNode, useId } from "react"
import { cx, focusRingInset } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"
import { WorkingEdge } from "../primitives/WorkingEdge.tsx"
import { asksMe, StateMark, type WorkState } from "./StateMark.tsx"

export interface SessionTileProps {
  readonly title: string
  readonly href?: string | undefined
  readonly state: WorkState
  /** Where it works. */
  readonly place?: string | undefined
  readonly meta?: ReactNode
  /** The grip `Wall` gives. */
  readonly grip?: ReactNode
  /** In the header, before "Expand". */
  readonly actions?: ReactNode
  readonly expanded?: boolean | undefined
  readonly onExpandedChange?: ((expanded: boolean) => void) | undefined
  /** It fills the tile and scrolls on its own: a `Conversation`. */
  readonly children: ReactNode
  readonly className?: string | undefined
}

/** One live session of a `Wall`: what it is, where it is, and what it says. */
export const SessionTile = ({
  title,
  href,
  state,
  place,
  meta,
  grip,
  actions,
  expanded = false,
  onExpandedChange,
  children,
  className,
}: SessionTileProps) => {
  const t = useT(ComponentsMessages)
  const id = useId()
  return (
    <article
      aria-labelledby={id}
      data-state={state}
      className={cx(
        "@container relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface shadow-xs",
        asksMe(state)
          ? "border-waiting-dot"
          : state === "failed"
            ? "border-danger-line"
            : "border-default",
        className,
      )}
    >
      {state === "working" ? <WorkingEdge /> : null}
      <header className="flex h-10 shrink-0 items-center gap-1.5 border-b border-subtle pr-1.5 pl-2">
        {grip}
        <StateMark state={state} iconOnly />
        <h2 id={id} className="min-w-0 truncate text-body font-medium text-primary">
          {href === undefined ? (
            title
          ) : (
            <a href={href} className={cx("rounded-sm hover:underline", focusRingInset)}>
              {title}
            </a>
          )}
        </h2>
        {place === undefined ? null : (
          <span className="hidden min-w-0 truncate text-small text-tertiary @[360px]:inline">
            {place}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-0.5">
          {present(meta) ? (
            <span className="mr-1 text-small text-tertiary tabular-nums">{meta}</span>
          ) : null}
          {actions}
          {onExpandedChange === undefined ? null : (
            <IconButton
              icon={expanded ? Minimize2 : Maximize2}
              size="xs"
              label={t(expanded ? "wallShrink" : "wallExpand", { name: title })}
              onClick={() => onExpandedChange(!expanded)}
            />
          )}
        </span>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </article>
  )
}
