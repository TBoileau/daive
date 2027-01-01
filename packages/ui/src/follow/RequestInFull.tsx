import { Globe } from "lucide-react"
import { type ReactNode, useEffect, useId, useRef } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { Button } from "../primitives/Button.tsx"
import { Chip } from "../primitives/Chip.tsx"

export interface RequestInFullProps {
  /** Which one it is: another one takes the focus this one had. */
  readonly id: string
  /** Who asks: a session, a run. */
  readonly from: { readonly label: string; readonly href?: string | undefined }
  /** Since when: a `RelativeTime`. */
  readonly time?: ReactNode
  /** Why it comes to me: "It changes the API". */
  readonly why?: ReactNode
  /** Its answer is seen outside of the app: a review, a comment. */
  readonly outside?: boolean | undefined
  /** What helps to answer: a `TemplateFrame`, a `Diff`. */
  readonly context?: ReactNode
  /** What it asks, with its actions: a `PermissionRequest`, a `QuestionRequest`, a `PlanRequest`. */
  readonly children: ReactNode
  /** How many come after it. */
  readonly after: number
  /** Puts it behind the others. */
  readonly onLater?: (() => void) | undefined
  readonly className?: string | undefined
}

/** One thing that waits for me, whole, with all it takes to answer it; then the next one. */
export const RequestInFull = ({
  id,
  from,
  time,
  why,
  outside = false,
  context,
  children,
  after,
  onLater,
  className,
}: RequestInFullProps) => {
  const t = useT(ComponentsMessages)
  const titleId = useId()
  const box = useRef<HTMLElement | null>(null)
  const shown = useRef(id)
  const inside = useRef(false)
  useEffect(() => {
    if (shown.current === id) return
    shown.current = id
    // The button that answered the last one is gone, and the focus with it.
    const active = document.activeElement
    const lost = active === null || active === document.body
    if (inside.current && (lost || box.current?.contains(active))) box.current?.focus()
  }, [id])
  return (
    <section
      ref={box}
      tabIndex={-1}
      aria-labelledby={titleId}
      onFocus={() => {
        inside.current = true
      }}
      onBlur={(event) => {
        // A node that is removed gives its focus to nothing: that is not leaving.
        if (event.relatedTarget !== null) {
          inside.current = event.currentTarget.contains(event.relatedTarget)
        }
      }}
      className={cx("@container flex min-w-0 flex-col gap-3 rounded-2xl", focusRing, className)}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 id={titleId} className="min-w-0 break-words text-body text-secondary">
          {from.href === undefined ? (
            <span className="font-medium text-primary">{from.label}</span>
          ) : (
            <a
              href={from.href}
              className={cx("rounded-sm font-medium text-primary hover:underline", focusRing)}
            >
              {from.label}
            </a>
          )}{" "}
          {t("requestWaits")}
        </h2>
        {present(time) ? <span className="text-small text-tertiary">{time}</span> : null}
        {outside ? <Chip icon={Globe}>{t("requestOutside")}</Chip> : null}
        <div className="ml-auto flex items-center gap-2">
          <p role="status" className="text-small text-tertiary tabular-nums">
            {t("requestAfter", { count: after })}
          </p>
          {onLater === undefined || after === 0 ? null : (
            <Button size="sm" variant="ghost" onClick={onLater}>
              {t("requestLater")}
            </Button>
          )}
        </div>
      </header>
      {present(why) ? <p className="break-words text-small text-secondary">{why}</p> : null}
      <div
        className={cx(
          "grid min-w-0 items-start gap-4",
          present(context) && "@4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]",
        )}
      >
        {children}
        {present(context) ? <div className="min-w-0">{context}</div> : null}
      </div>
    </section>
  )
}
