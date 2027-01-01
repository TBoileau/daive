import { type ReactNode, useLayoutEffect, useRef, useState } from "react"
import { cx, focusRingInset } from "./cx.ts"

/**
 * What may be wider than its place: it scrolls across, and the keys reach it, but only when there
 * is something to scroll to (a stop for nothing slows who walks with Tab).
 */
export const ScrollX = ({
  title,
  className,
  children,
}: {
  readonly title?: string | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}) => {
  const box = useRef<HTMLDivElement | null>(null)
  const [wider, setWider] = useState(false)
  // Before it is shown: it is never there with no way to scroll it from the keyboard.
  useLayoutEffect(() => {
    const node = box.current
    if (node === null || typeof ResizeObserver === "undefined") return
    const measure = () => setWider(node.scrollWidth > node.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    for (const child of node.children) observer.observe(child)
    return () => observer.disconnect()
  }, [])
  return (
    <div
      ref={box}
      title={title}
      tabIndex={wider ? 0 : undefined}
      className={cx("overflow-x-auto", focusRingInset, className)}
    >
      {children}
    </div>
  )
}
