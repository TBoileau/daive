import { type RefObject, useLayoutEffect, useState } from "react"

export interface ThumbBox {
  readonly left: number
  readonly width: number
}

/**
 * Where the child of `track` that matches `selector` sits, for a mark that slides under it.
 * Measured again when `key` or the track's width changes; `null` when nothing is laid out.
 */
export const useThumb = (
  track: RefObject<HTMLElement | null>,
  selector: string,
  key: string,
): ThumbBox | null => {
  const [box, setBox] = useState<ThumbBox | null>(null)
  useLayoutEffect(() => {
    const node = track.current
    if (node === null) return
    const measure = () => {
      const current = node.querySelector<HTMLElement>(selector)
      setBox(
        current === null || current.offsetWidth === 0
          ? null
          : { left: current.offsetLeft, width: current.offsetWidth },
      )
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [track, selector, key])
  return box
}
