import { Square } from "lucide-react"
import { type ReactNode, useId, useRef } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { besideKey, useFocusKept } from "../internal/useFocusKept.ts"
import { ComponentsMessages } from "../messages.ts"
import { Pill } from "../primitives/Badge.tsx"
import { IconButton } from "../primitives/IconButton.tsx"
import { asksMe, StateMark, type WorkState } from "../sessions/StateMark.tsx"

export interface RunningItem {
  readonly key: string
  readonly title: string
  readonly href: string
  readonly state: WorkState
  /** What it does now, in a few words: "Runs the tests". */
  readonly doing?: string | undefined
  /** Since when: an `Elapsed`. */
  readonly time?: ReactNode
  /** Its "Stop" was pressed, and it has not stopped yet. */
  readonly stopping?: boolean | undefined
}

export interface RunningNowProps {
  readonly title: string
  readonly items: ReadonlyArray<RunningItem>
  /** Without it, nothing has its "Stop". What is over never has. */
  readonly onStop?: ((key: string) => void) | undefined
  /** When nothing runs. */
  readonly empty: ReactNode
  readonly className?: string | undefined
}

/** What is at work, small enough to stay in sight under something else. */
export const RunningNow = ({ title, items, onStop, empty, className }: RunningNowProps) => {
  const t = useT(ComponentsMessages)
  const titleId = useId()
  const box = useRef<HTMLUListElement | null>(null)
  const keepFocus = useFocusKept(box)
  const keys = items.map(({ key }) => key)
  return (
    <section
      aria-labelledby={titleId}
      className={cx("@container flex min-w-0 flex-col gap-2", className)}
    >
      <h2 id={titleId} className="flex items-center gap-2 text-small font-medium text-secondary">
        {title}
        {items.length === 0 ? null : <Pill>{items.length}</Pill>}
      </h2>
      {items.length === 0 ? (
        <p className="text-small text-tertiary">{empty}</p>
      ) : (
        <ul ref={box} className="grid gap-2 @lg:grid-cols-2 @4xl:grid-cols-3">
          {items.map(({ key, title: name, href, state, doing, time, stopping }) => (
            <li
              key={key}
              className="flex min-w-0 items-center gap-1 rounded-xl border border-default bg-raised pr-1.5 transition-colors duration-fast hover:border-strong"
            >
              <a
                href={href}
                data-focus={key}
                className={cx(
                  "flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2 pl-3",
                  focusRing,
                )}
              >
                <StateMark state={state} iconOnly />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span title={name} className="truncate text-body font-medium text-primary">
                    {name}
                  </span>
                  {doing === undefined ? null : (
                    <span className="truncate text-small text-tertiary">{doing}</span>
                  )}
                </span>
                {present(time) ? (
                  <span className="shrink-0 text-small text-tertiary tabular-nums">{time}</span>
                ) : null}
              </a>
              {onStop === undefined || !(state === "working" || asksMe(state)) ? null : (
                <IconButton
                  icon={Square}
                  size="xs"
                  label={t("stopNamed", { name })}
                  pending={stopping}
                  onClick={() => {
                    keepFocus(key, ...besideKey(keys, key))
                    onStop(key)
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
