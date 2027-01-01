import { useEffect, useEffectEvent, useRef, useState } from "react"
import { cx } from "../internal/cx.ts"

export interface SandboxFrameProps {
  /** Names what it shows. */
  readonly title: string
  /** A whole HTML document. It runs with no origin: it reads nothing of the app. */
  readonly html: string
  /**
   * Given to the document as a message, `{ type: "data", data }`, once loaded and at
   * each change. Keep it stable (`useMemo`): another object is another change.
   */
  readonly data?: unknown
  /**
   * What the document posts to its parent. `{ type: "height", height }` is the frame's own: it
   * sets its height.
   */
  readonly onMessage?: ((message: unknown) => void) | undefined
  /** `content`: as high as the document says; `fill`: as its parent. */
  readonly height?: "content" | "fill" | undefined
  readonly className?: string | undefined
}

const MAX_HEIGHT = 20_000

/** Code of someone else, drawn apart from the app: no access to its page, its storage, its address. */
export const SandboxFrame = (props: SandboxFrameProps) => <Frame key={props.html} {...props} />

const Frame = ({
  title,
  html,
  data,
  onMessage,
  height = "content",
  className,
}: SandboxFrameProps) => {
  const frame = useRef<HTMLIFrameElement | null>(null)
  const [own, setOwn] = useState(160)
  /** A second load is another page, reached by a link: it gets nothing, and is not heard. */
  const loads = useRef(0)
  const give = useEffectEvent(() => {
    if (loads.current !== 1) return
    // It has no origin to name.
    frame.current?.contentWindow?.postMessage({ type: "data", data }, "*")
  })
  const hear = useEffectEvent((event: MessageEvent<unknown>) => {
    if (loads.current > 1 || event.source !== frame.current?.contentWindow) return
    const said = event.data
    if (typeof said === "object" && said !== null && "type" in said && said.type === "height") {
      const asked = "height" in said ? said.height : null
      if (typeof asked === "number" && Number.isFinite(asked) && asked >= 0) {
        setOwn(Math.min(MAX_HEIGHT, Math.ceil(asked)))
      }
      return
    }
    onMessage?.(said)
  })
  useEffect(() => {
    const listen = (event: MessageEvent<unknown>) => hear(event)
    window.addEventListener("message", listen)
    return () => window.removeEventListener("message", listen)
  }, [])
  // Given again when it changes.
  useEffect(() => give(), [data])
  return (
    <iframe
      ref={frame}
      title={title}
      srcDoc={html}
      // Never `allow-same-origin`: with scripts, it would undo the sandbox.
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      onLoad={() => {
        loads.current += 1
        give()
      }}
      className={cx("block w-full border-0", height === "fill" && "h-full", className)}
      style={height === "fill" ? undefined : { height: own }}
    />
  )
}
