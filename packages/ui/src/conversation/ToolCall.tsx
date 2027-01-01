import { Ban, Check, ChevronRight, Clock, Wrench, X } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { cx, focusRingInset } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { Spinner } from "../primitives/Spinner.tsx"
import { WorkingEdge } from "../primitives/WorkingEdge.tsx"
import type { LucideIcon } from "../types.ts"

export type ToolCallStatus = "pending" | "running" | "done" | "failed" | "denied"

const STATUS = {
  pending: { word: "toolPending", icon: Clock, tone: "text-waiting-dot" },
  running: { word: "toolRunning", icon: null, tone: "text-accent" },
  done: { word: "toolDone", icon: Check, tone: "text-success-dot" },
  failed: { word: "toolFailed", icon: X, tone: "text-danger-dot" },
  denied: { word: "toolDenied", icon: Ban, tone: "text-tertiary" },
} as const satisfies Record<
  ToolCallStatus,
  { readonly word: string; readonly icon: LucideIcon | null; readonly tone: string }
>

export interface ToolCallProps {
  /** What is done, as one says it: "Read a file". */
  readonly title: ReactNode
  /** On what, in mono: a path, a command. Cut to one line. */
  readonly target?: string | undefined
  readonly icon?: LucideIcon | undefined
  readonly status: ToolCallStatus
  /** How long it took, a diff's size. */
  readonly meta?: ReactNode
  /** What it was given and what it gave, unfolded on demand. */
  readonly children?: ReactNode
  readonly defaultOpen?: boolean | undefined
  /** Under the line, always in sight: the buttons that allow or refuse it. */
  readonly actions?: ReactNode
  readonly className?: string | undefined
}

/** One thing an assistant did, on one line, with its detail behind it. */
export const ToolCall = ({
  title,
  target,
  icon: Icon = Wrench,
  status,
  meta,
  children,
  defaultOpen = false,
  actions,
  className,
}: ToolCallProps) => {
  const t = useT(ComponentsMessages)
  const id = useId()
  const [open, setOpen] = useState(defaultOpen)
  const look = STATUS[status]
  const Mark = look.icon
  const foldable = present(children)
  const line = (
    <>
      <Icon aria-hidden className="size-4 shrink-0 text-tertiary" />
      <span className="min-w-0 truncate font-medium text-primary">{title}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-mono text-secondary" title={target}>
        {target}
      </span>
      {meta === undefined ? null : (
        <span className="shrink-0 text-small text-tertiary tabular-nums">{meta}</span>
      )}
      <span className={cx("flex shrink-0 items-center", look.tone)}>
        {Mark === null ? <Spinner size={14} /> : <Mark aria-hidden className="size-3.5" />}
        <span className="sr-only">{t(look.word)}</span>
      </span>
      {foldable ? (
        <ChevronRight
          aria-hidden
          className={cx(
            "size-4 shrink-0 text-tertiary transition-transform duration-base ease-out",
            open && "rotate-90",
          )}
        />
      ) : null}
    </>
  )
  const row = "flex h-9 w-full min-w-0 items-center gap-2 px-3 text-left text-body"
  return (
    <div
      data-status={status}
      className={cx(
        "relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-raised",
        status === "pending"
          ? "border-waiting-line"
          : status === "failed"
            ? "border-danger-line"
            : "border-default",
        className,
      )}
    >
      {status === "running" ? <WorkingEdge /> : null}
      {foldable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className={cx(
            row,
            "rounded-xl transition-colors duration-fast hover:bg-hover/60",
            focusRingInset,
          )}
        >
          {line}
        </button>
      ) : (
        <div className={row}>{line}</div>
      )}
      {!present(actions) ? null : (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-waiting-line bg-waiting-soft px-3 py-2">
          {actions}
        </div>
      )}
      {foldable ? (
        <div
          id={id}
          inert={!open}
          className={cx(
            "grid transition-[grid-template-rows] duration-base ease-out",
            open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="flex flex-col gap-3 border-t border-subtle p-3">{children}</div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** A part of a call's detail, under its name: "Input", "Output" or your own. */
export const ToolCallPart = ({
  part,
  children,
}: {
  readonly part: "input" | "output" | { readonly label: ReactNode }
  readonly children: ReactNode
}) => {
  const t = useT(ComponentsMessages)
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-caption font-medium text-tertiary">
        {part === "input" ? t("toolInput") : part === "output" ? t("toolOutput") : part.label}
      </span>
      {children}
    </div>
  )
}
