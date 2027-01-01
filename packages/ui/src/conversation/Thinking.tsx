import { Brain, ChevronRight } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { ShinyText } from "../effects/ShinyText.tsx"
import { cx, focusRing } from "../internal/cx.ts"
import { useFormatters, useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"

export interface ThinkingProps {
  /** Still at it: its words shine. */
  readonly active?: boolean | undefined
  /** How long it took, once over. */
  readonly durationMs?: number | undefined
  /** What was thought, folded until asked. */
  readonly children?: ReactNode
  readonly className?: string | undefined
}

/** What goes on before an answer: one quiet line, its content for who wants it. */
export const Thinking = ({ active = false, durationMs, children, className }: ThinkingProps) => {
  const t = useT(ComponentsMessages)
  const f = useFormatters()
  const id = useId()
  const [open, setOpen] = useState(false)
  const words = (
    <ShinyText active={active}>
      {active || durationMs === undefined
        ? t("thinking")
        : t("thoughtFor", { duration: f.duration(durationMs) })}
    </ShinyText>
  )
  const icon = <Brain aria-hidden className="size-4 shrink-0 text-tertiary" />
  if (children === undefined || children === null) {
    return (
      <p
        role={active ? "status" : undefined}
        className={cx("flex items-center gap-2 text-body", className)}
      >
        {icon}
        {words}
      </p>
    )
  }
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cx("group/think flex w-fit items-center gap-2 rounded-md text-body", focusRing)}
      >
        {icon}
        {words}
        <ChevronRight
          aria-hidden
          className={cx(
            "size-3.5 text-tertiary transition-transform duration-base group-hover/think:text-primary",
            open && "rotate-90",
          )}
        />
      </button>
      <div
        id={id}
        inert={!open}
        className={cx(
          "grid transition-[grid-template-rows,opacity] duration-base ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="ml-2 border-l-2 border-default py-1 pl-4 text-body text-secondary">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
