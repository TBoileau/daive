import { X } from "lucide-react"
import type { ReactNode } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"
import { asksMe, StateMark, type WorkState } from "./StateMark.tsx"

export interface SessionItem {
  readonly key: string
  readonly title: string
  readonly href: string
  readonly state: WorkState
  /** Where it works: a workspace, a branch. */
  readonly place?: string | undefined
  /** Since when, how long. */
  readonly meta?: ReactNode
  readonly current?: boolean | undefined
  /** Why it cannot be closed now. */
  readonly closeRefused?: string | undefined
}

export interface SessionListProps {
  readonly title: string
  readonly sessions: ReadonlyArray<SessionItem>
  readonly onOpen?: ((key: string) => void) | undefined
  /** Without it, no session has its "Close". */
  readonly onClose?: ((key: string) => void) | undefined
  /** When there is none. */
  readonly empty?: ReactNode
  /** Under them: start one, see them all. */
  readonly footer?: ReactNode
  readonly className?: string | undefined
}

/** The sessions under way, those that wait for me first: what the bar on the right opens. */
export const SessionList = ({
  title,
  sessions,
  onOpen,
  onClose,
  empty,
  footer,
  className,
}: SessionListProps) => {
  const t = useT(ComponentsMessages)
  const waiting = sessions.filter((session) => asksMe(session.state)).length
  const working = sessions.filter((session) => session.state === "working").length
  const ordered = [...sessions].sort(
    (one, other) => Number(asksMe(other.state)) - Number(asksMe(one.state)),
  )
  return (
    <div className={cx("flex flex-col", className)}>
      <div className="flex flex-wrap items-baseline gap-x-2 px-4 pt-3.5 pb-2">
        <h2 className="text-heading text-primary">{title}</h2>
        <p className="flex gap-x-2 text-small">
          {waiting === 0 ? null : (
            <span className="text-waiting">{t("sessionsWaiting", { count: waiting })}</span>
          )}
          {working === 0 ? null : (
            <span className="text-working">{t("sessionsWorking", { count: working })}</span>
          )}
        </p>
      </div>
      {sessions.length === 0 ? (
        <div className="px-4 pb-4 text-small text-secondary">{empty}</div>
      ) : (
        <ul className="flex flex-col gap-0.5 px-2 pb-2">
          {ordered.map((session) => (
            <li
              key={session.key}
              className={cx(
                "group/session flex items-center gap-1 rounded-lg pr-1 transition-colors duration-fast",
                session.current === true ? "bg-selected" : "hover:bg-hover",
              )}
            >
              <a
                href={session.href}
                aria-current={session.current === true ? "page" : undefined}
                onClick={() => onOpen?.(session.key)}
                className={cx(
                  "flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-2 pl-2",
                  focusRing,
                )}
              >
                <StateMark state={session.state} iconOnly />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body font-medium text-primary">
                    {session.title}
                  </span>
                  {session.place === undefined ? null : (
                    <span className="truncate text-small text-tertiary">{session.place}</span>
                  )}
                </span>
                {present(session.meta) ? (
                  <span className="shrink-0 text-small text-tertiary tabular-nums">
                    {session.meta}
                  </span>
                ) : null}
              </a>
              {onClose === undefined ? null : (
                <IconButton
                  icon={X}
                  size="xs"
                  label={t("closeSession", { name: session.title })}
                  disabledReason={session.closeRefused}
                  onClick={() => onClose(session.key)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {present(footer) ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-subtle px-3 py-2">
          {footer}
        </div>
      ) : null}
    </div>
  )
}
