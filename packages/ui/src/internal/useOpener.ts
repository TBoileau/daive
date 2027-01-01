import { useRef } from "react"

/**
 * Who had the focus before a modal layer took it. Radix gives it back to its own trigger only: a
 * layer opened by the page's state would leave it on the body.
 */
export const useOpener = () => {
  const opener = useRef<HTMLElement | null>(null)
  return {
    /** Before the layer moves the focus (`onOpenAutoFocus`). */
    remember: () => {
      const active = document.activeElement
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null
    },
    /** As the layer closes. False when who opened it is gone. */
    giveBack: (): boolean => {
      const node = opener.current
      opener.current = null
      if (node === null || !node.isConnected) return false
      node.focus({ preventScroll: true })
      return true
    },
  }
}
