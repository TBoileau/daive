import { type ReactNode, useEffect, useRef, useState } from "react"
import { cx } from "../internal/cx.ts"

export interface RevealProps {
  readonly children: ReactNode
  /** Its children arrive one after the other. */
  readonly stagger?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * What rises into place the first time it is scrolled to. The content is there from the start for
 * screen readers and for find-in-page; where nothing observes the scroll, it simply shows.
 */
export const Reveal = ({ children, stagger = false, className }: RevealProps) => {
  const box = useRef<HTMLDivElement | null>(null)
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined")
  useEffect(() => {
    const node = box.current
    if (seen || node === null) return
    // From its first pixel: a share of it may never fit, when it is taller than the window.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting === true) setSeen(true)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [seen])
  return (
    <div
      ref={box}
      data-seen={seen ? "" : undefined}
      className={cx(seen ? (stagger ? "stagger" : "animate-rise") : "opacity-0", className)}
    >
      {children}
    </div>
  )
}
