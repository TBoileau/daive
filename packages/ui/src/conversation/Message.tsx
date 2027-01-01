import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"
import { present } from "../internal/present.ts"

export interface MessageProps {
  /** `user`: on the right, in a bubble; `assistant`: across the whole width; `system`: a line. */
  readonly from: "user" | "assistant" | "system"
  /** Who speaks, as shown and as said to screen readers. */
  readonly author: string
  /** An `Avatar`, a `BrandMark`. */
  readonly avatar?: ReactNode
  readonly time?: ReactNode
  /** Files, images, under the words. */
  readonly attachments?: ReactNode
  /** Copy, retry, edit: shown on hover and focus, always on a touch screen. */
  readonly actions?: ReactNode
  /** Still being written: a caret blinks at its end. */
  readonly streaming?: boolean | undefined
  readonly children: ReactNode
  readonly className?: string | undefined
}

/** One turn of a conversation. Its content is free: a `Markdown`, a `ToolCall`, a `Diff`. */
export const Message = ({
  from,
  author,
  avatar,
  time,
  attachments,
  actions,
  streaming = false,
  children,
  className,
}: MessageProps) => {
  if (from === "system") {
    return (
      <div className={cx("flex items-center gap-3 text-small text-tertiary", className)}>
        <span aria-hidden className="h-px flex-1 bg-default" />
        <span>{children}</span>
        <span aria-hidden className="h-px flex-1 bg-default" />
      </div>
    )
  }
  const mine = from === "user"
  return (
    <article
      aria-label={author}
      aria-busy={streaming || undefined}
      data-from={from}
      className={cx("group/message flex min-w-0 gap-3", mine && "flex-row-reverse", className)}
    >
      {!present(avatar) ? null : <div className="shrink-0 pt-0.5">{avatar}</div>}
      <div
        className={cx("flex min-w-0 flex-col gap-1.5", mine ? "max-w-[85%] items-end" : "flex-1")}
      >
        {mine && !present(time) ? null : (
          <div className="flex items-baseline gap-2">
            {mine ? null : <span className="text-body font-semibold text-primary">{author}</span>}
            {present(time) ? <span className="text-small text-tertiary">{time}</span> : null}
          </div>
        )}
        <div
          className={cx(
            "min-w-0 max-w-full text-body-prose text-primary",
            mine &&
              "rounded-2xl rounded-tr-md bg-selected px-3.5 py-2 ring-1 ring-working-line/60 ring-inset",
          )}
        >
          {children}
          {streaming ? (
            <span
              aria-hidden
              className="ml-0.5 inline-block h-[1em] w-[3px] animate-caret rounded-full bg-accent align-[-0.15em]"
            />
          ) : null}
        </div>
        {!present(attachments) ? null : (
          <div className={cx("flex flex-wrap gap-1.5", mine && "justify-end")}>{attachments}</div>
        )}
        {!present(actions) ? null : (
          <div
            className={cx(
              "flex h-7 items-center gap-0.5 opacity-0 transition-opacity duration-fast group-focus-within/message:opacity-100 group-hover/message:opacity-100 pointer-coarse:opacity-100",
              mine ? "-mr-1.5" : "-ml-1.5",
            )}
          >
            {actions}
          </div>
        )}
      </div>
    </article>
  )
}
