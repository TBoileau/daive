import { type RefObject, useLayoutEffect, useRef } from "react"

/**
 * Keeps the focus near a control whose press may take it off the page, or move it: call the result
 * with the `data-focus` of what should have it then, the best first.
 */
export const useFocusKept = (box: RefObject<HTMLElement | null>) => {
  const wanted = useRef<ReadonlyArray<string>>([])
  useLayoutEffect(() => {
    if (wanted.current.length === 0) return
    const active = document.activeElement
    if (active !== null && active !== document.body) {
      // I went elsewhere before the answer came: it stays there.
      if (box.current?.contains(active) !== true) wanted.current = []
      return
    }
    for (const key of wanted.current) {
      const place = box.current?.querySelector<HTMLElement>(
        `[data-focus="${CSS.escape(key)}"]:not([aria-disabled=true], :disabled)`,
      )
      if (!place) continue
      place.focus()
      break
    }
    wanted.current = []
  })
  return (...keys: ReadonlyArray<string>) => {
    wanted.current = keys
  }
}

/** What is beside one of `keys`: what comes after it first. */
export const besideKey = (keys: ReadonlyArray<string>, key: string): ReadonlyArray<string> => {
  const at = keys.indexOf(key)
  return [keys[at + 1], keys[at - 1]].filter((one) => one !== undefined)
}
