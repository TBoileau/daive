import type { PointerEvent, ReactNode } from "react"
import { cx, focusRing } from "../internal/cx.ts"

export interface SpotlightCardProps {
  readonly children: ReactNode
  /** The whole card is a link. */
  readonly href?: string | undefined
  /** The whole card is a button; with `href`, called as the link is followed. */
  readonly onClick?: (() => void) | undefined
  readonly className?: string | undefined
}

const follow = (event: PointerEvent<HTMLElement>) => {
  const node = event.currentTarget
  const box = node.getBoundingClientRect()
  node.style.setProperty("--spot-x", `${event.clientX - box.left}px`)
  node.style.setProperty("--spot-y", `${event.clientY - box.top}px`)
}

/**
 * A card that a light follows under the pointer: a gallery of choices, a catalog of templates.
 * The light is only an accent; what can be clicked also lifts and takes the focus ring.
 */
export const SpotlightCard = ({ children, href, onClick, className }: SpotlightCardProps) => {
  const usable = href !== undefined || onClick !== undefined
  const look = cx(
    "group/spot relative block w-full min-w-0 overflow-hidden rounded-xl border border-default bg-raised p-4 text-left shadow-xs",
    "transition-[border-color,box-shadow,translate] duration-base ease-out hover:border-strong",
    usable && cx("motion-safe:hover:-translate-y-0.5 hover:shadow-sm", focusRing),
    className,
  )
  const content = (
    <>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(260px_circle_at_var(--spot-x,50%)_var(--spot-y,0%),var(--daive-glow),transparent_70%)] opacity-0 transition-opacity duration-deliberate group-hover/spot:opacity-100"
      />
      <span className="relative block">{children}</span>
    </>
  )
  if (href !== undefined) {
    return (
      <a href={href} onClick={onClick} onPointerMove={follow} className={look}>
        {content}
      </a>
    )
  }
  if (onClick !== undefined) {
    return (
      <button type="button" onClick={onClick} onPointerMove={follow} className={look}>
        {content}
      </button>
    )
  }
  return (
    <div onPointerMove={follow} className={look}>
      {content}
    </div>
  )
}
