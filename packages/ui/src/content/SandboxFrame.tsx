import { useEffect, useEffectEvent, useRef, useState } from "react"
import { cx } from "../internal/cx.ts"

export interface SandboxFrameProps {
  /** Names what it shows. */
  readonly title: string
  /**
   * A whole HTML document. It runs with no origin: it reads nothing of the app. Once loaded, it
   * gets a `message` event, `{ type: "connect" }`, whose `ports[0]` is how the two talk.
   */
  readonly html: string
  /**
   * Given on the port, `{ type: "data", data }`, first and at each change. Keep it stable
   * (`useMemo`): another object is another change.
   */
  readonly data?: unknown
  /**
   * What the document posts on the port. `{ type: "height", height }` is the frame's own: it sets
   * its height.
   */
  readonly onMessage?: ((message: unknown) => void) | undefined
  /** `content`: as high as the document says; `fill`: as its parent. */
  readonly height?: "content" | "fill" | undefined
  readonly className?: string | undefined
}

const MAX_HEIGHT = 20_000
/** A document that leaves again that soon is not put back: it would never end. */
const SETTLED = 2000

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
  /** It dies with the document it was given to: a page reached by a link has no part in it. */
  const port = useRef<MessagePort | null>(null)
  const putBackAt = useRef(0)
  const [turn, setTurn] = useState(0)
  const [own, setOwn] = useState(160)
  const give = useEffectEvent(() => port.current?.postMessage({ type: "data", data }))
  const hear = useEffectEvent((said: unknown) => {
    if (typeof said === "object" && said !== null && "type" in said && said.type === "height") {
      const asked = "height" in said ? said.height : null
      if (typeof asked === "number" && Number.isFinite(asked) && asked >= 0) {
        setOwn(Math.min(MAX_HEIGHT, Math.ceil(asked)))
      }
      return
    }
    onMessage?.(said)
  })
  const listen = useRef((said: unknown) => {
    void said
  })
  useEffect(() => {
    listen.current = (said) => hear(said)
    return () => {
      port.current?.close()
      port.current = null
    }
  }, [])
  // Given again when it changes.
  useEffect(() => give(), [data])
  const onLoad = () => {
    if (port.current !== null) {
      // Another page, or the same one moved elsewhere in the app: the document is put back.
      port.current.close()
      port.current = null
      if (Date.now() - putBackAt.current < SETTLED) return
      putBackAt.current = Date.now()
      setTurn((one) => one + 1)
      return
    }
    const channel = new MessageChannel()
    channel.port1.onmessage = (event: MessageEvent<unknown>) => listen.current(event.data)
    port.current = channel.port1
    // It has no origin to name.
    frame.current?.contentWindow?.postMessage({ type: "connect" }, "*", [channel.port2])
    channel.port1.postMessage({ type: "data", data })
  }
  return (
    <iframe
      key={turn}
      ref={frame}
      title={title}
      srcDoc={html}
      // Never `allow-same-origin`: with scripts, it would undo the sandbox.
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      onLoad={onLoad}
      className={cx("block w-full border-0", height === "fill" && "h-full", className)}
      style={height === "fill" ? undefined : { height: own }}
    />
  )
}
