import { ArrowDown } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { cx, focusRingInset } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { Button } from "../primitives/Button.tsx"

/** This close to the end, one is at the end. */
const NEAR = 48

export interface ConversationProps {
  readonly children: ReactNode
  /** Under the messages, always in sight: a `Composer`. */
  readonly footer?: ReactNode
  readonly "aria-label"?: string | undefined
  readonly className?: string | undefined
}

/**
 * The messages and what one writes under them. It follows the end while one is there; scrolled up
 * to read, it stays put and a button leads back.
 */
export const Conversation = ({ children, footer, className, ...aria }: ConversationProps) => {
  const t = useT(ComponentsMessages)
  const box = useRef<HTMLDivElement | null>(null)
  const content = useRef<HTMLDivElement | null>(null)
  const atEnd = useRef(true)
  const lastTop = useRef(0)
  const [away, setAway] = useState(false)
  useEffect(() => {
    const node = box.current
    const inside = content.current
    if (node === null || inside === null) return
    const toEnd = () => {
      if (!atEnd.current) return
      node.scrollTop = node.scrollHeight
      lastTop.current = node.scrollTop
    }
    toEnd()
    if (typeof ResizeObserver === "undefined") return
    // Words that stream in, an image that loads, the composer that grows.
    const observer = new ResizeObserver(toEnd)
    observer.observe(inside)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const onScroll = () => {
    const node = box.current
    if (node === null) return
    // Going up leaves the end, however little, and going down near it comes back. Content that
    // shrinks also moves up, but right to the end.
    const gap = node.scrollHeight - node.scrollTop - node.clientHeight
    if (gap <= 1) atEnd.current = true
    else if (node.scrollTop < lastTop.current) atEnd.current = false
    else if (gap < NEAR && node.scrollTop > lastTop.current) atEnd.current = true
    lastTop.current = node.scrollTop
    setAway(!atEnd.current)
  }
  return (
    <section
      aria-label={aria["aria-label"] ?? t("conversation")}
      className={cx("flex h-full min-h-0 flex-col", className)}
    >
      <div className="relative min-h-0 flex-1">
        <div
          ref={box}
          role="log"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolled region the keys must reach.
          tabIndex={0}
          aria-label={t("conversation")}
          onScroll={onScroll}
          className={cx("h-full overflow-y-auto overscroll-contain", focusRingInset)}
        >
          <div ref={content} className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
            {children}
          </div>
        </div>
        {away ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <Button
              size="sm"
              icon={ArrowDown}
              className="pointer-events-auto animate-rise rounded-full! shadow-md!"
              onClick={() => {
                const node = box.current
                atEnd.current = true
                // This button goes away once there.
                node?.focus({ preventScroll: true })
                node?.scrollTo({ top: node.scrollHeight, behavior: "smooth" })
              }}
            >
              {t("toLatest")}
            </Button>
          </div>
        ) : null}
      </div>
      {!present(footer) ? null : (
        <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pb-4">{footer}</div>
      )}
    </section>
  )
}
