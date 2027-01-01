import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { present } from "../internal/present.ts"
import { Tooltip } from "../overlay/Tooltip.tsx"
import { CountBadge } from "../primitives/Badge.tsx"
import { WorkingEdge } from "../primitives/WorkingEdge.tsx"
import type { LucideIcon } from "../types.ts"

const LOOKS = {
  plain: "text-secondary hover:bg-hover hover:text-primary data-[state=open]:bg-hover",
  waiting: "bg-waiting-soft text-waiting ring-1 ring-waiting-line ring-inset",
  brand: cx(
    "bg-linear-to-br from-brand-from to-brand-to text-white shadow-md",
    "transition-transform duration-base ease-out hover:scale-105 active:scale-95",
    "aria-expanded:ring-2 aria-expanded:ring-focus aria-expanded:ring-offset-2 aria-expanded:ring-offset-canvas",
  ),
} as const

export interface RailButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label" | "title"> {
  /** Its name, and its tooltip. */
  readonly label: string
  readonly icon?: LucideIcon | undefined
  /** In place of the icon: a `Ring`. */
  readonly children?: ReactNode
  /** `brand`: the assistant's; `waiting`: something waits for me. */
  readonly look?: keyof typeof LOOKS | undefined
  readonly count?:
    | { readonly value: number; readonly tone: "accent" | "waiting"; readonly label: string }
    | undefined
  /** On its lower corner, 16 px: the state of what it opens. */
  readonly mark?: ReactNode
  /** Something goes on behind it. */
  readonly working?: boolean | undefined
  readonly shortcut?: string | undefined
  /** It leads somewhere: a link, drawn the same. */
  readonly href?: string | undefined
  /** It leads to the page I am on. */
  readonly current?: boolean | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

/** A button of the bar on the right of an app (`AppShell.aside`), or the trigger of its popover. */
export const RailButton = ({
  label,
  icon: Icon,
  children,
  look = "plain",
  count,
  mark,
  working = false,
  shortcut,
  href,
  current = false,
  className,
  type = "button",
  ...props
}: RailButtonProps) => {
  const named = {
    "aria-label": count === undefined ? label : `${label}, ${count.label}`,
    "aria-busy": working || undefined,
    ...(current ? { "aria-current": href === undefined ? true : ("page" as const) } : {}),
    className: cx(
      "relative flex size-10 shrink-0 items-center justify-center transition-colors duration-fast",
      look === "brand" ? "rounded-full" : "rounded-xl",
      LOOKS[look],
      current && "ring-2 ring-accent ring-inset",
      focusRing,
      className,
    ),
  }
  const content = (
    <>
      {working && look !== "brand" ? (
        <span aria-hidden className="absolute inset-0 overflow-hidden rounded-xl">
          <WorkingEdge />
        </span>
      ) : null}
      {Icon === undefined ? children : <Icon aria-hidden className="size-5" />}
      {count === undefined || count.value === 0 ? null : (
        <span aria-hidden className="absolute -top-1 -right-1 flex rounded-full ring-2 ring-canvas">
          <CountBadge count={count.value} tone={count.tone} label="" />
        </span>
      )}
      {present(mark) ? (
        <span className="pointer-events-none absolute -right-1 -bottom-1 flex rounded-full bg-raised p-0.5 shadow-sm ring-1 ring-default">
          {mark}
        </span>
      ) : null}
    </>
  )
  return (
    <Tooltip side="left" content={label} shortcut={shortcut} said={shortcut === undefined}>
      {href === undefined ? (
        <button {...props} {...named} type={type}>
          {content}
        </button>
      ) : (
        <a
          {...(props as AnchorHTMLAttributes<HTMLAnchorElement> & { ref?: Ref<HTMLAnchorElement> })}
          {...named}
          href={href}
        >
          {content}
        </a>
      )}
    </Tooltip>
  )
}
