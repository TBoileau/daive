import { type RefObject, useEffect, useState } from "react"

const whole = (width: number) => width

/**
 * The width of an element, followed as it changes; `null` before it is measured. `read` keeps only
 * what matters of it, so that the rest draws nothing again: a function that never changes.
 */
export const useWidth = (
  ref: RefObject<HTMLElement | null>,
  read: (width: number) => number = whole,
): number | null => {
  const [width, setWidth] = useState<number | null>(null)
  useEffect(() => {
    const node = ref.current
    if (node === null || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setWidth(read(entry.contentRect.width))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref, read])
  return width
}
