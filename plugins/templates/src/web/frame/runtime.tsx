import * as react from "react"
import { Component, type ComponentType, type ReactNode, useLayoutEffect } from "react"
import * as jsx from "react/jsx-runtime"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import type { FromView, ToView } from "./messages.ts"

/** What runs in the frame of a view, before its code: see `documentOf`. */

// It would reach a server of its choice, which no policy of a document forbids.
for (const name of ["RTCPeerConnection", "webkitRTCPeerConnection", "WebTransport"]) {
  Reflect.deleteProperty(window, name)
}

const MODULES: Readonly<Record<string, unknown>> = { react, "react/jsx-runtime": jsx }

/** What a view is given. */
type Props = ToView["props"] & {
  readonly run: (inputs?: unknown) => void
  readonly act: (action: string, input?: unknown) => void
}

interface GuardProps {
  readonly of: unknown
  readonly children: ReactNode
}

/** Says why the view fails, until it is given something else. */
class Guard extends Component<GuardProps, { readonly error: unknown }> {
  override state = { error: null }
  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? "It failed." }
  }
  override componentDidUpdate(before: GuardProps) {
    if (before.of !== this.props.of && this.state.error !== null) this.setState({ error: null })
  }
  override render() {
    return this.state.error === null ? this.props.children : <Failed error={this.state.error} />
  }
}

const Failed = ({ error }: { readonly error: unknown }) => (
  <pre role="alert" className="daive-failed">
    {error instanceof Error ? error.message : String(error)}
  </pre>
)

const Measured = ({ tell, children }: { tell: () => void; children: ReactNode }) => {
  useLayoutEffect(tell)
  return children
}

/** A frame without `allow-forms` sends no form, and does not say that one was to be: it is said here. */
const sayForms = () =>
  window.addEventListener("click", (event) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>("button, input")
    const form = button?.form
    if (event.defaultPrevented || button?.type !== "submit" || form == null || button.disabled) {
      return
    }
    event.preventDefault()
    if (form.noValidate || form.reportValidity()) {
      form.dispatchEvent(
        new SubmitEvent("submit", { bubbles: true, cancelable: true, submitter: button }),
      )
    }
  })

/** A link would take the frame away from its view: the page is asked to open it. */
const sayLinks = (open: (href: string) => void) =>
  window.addEventListener("click", (event) => {
    const link = (event.target as Element | null)?.closest("a[href]")
    if (link == null) return
    const href = link.getAttribute("href") ?? ""
    if (href.startsWith("#")) return
    if (!event.defaultPrevented) open(href)
    event.preventDefault()
  })

/** Draws the view `body` exports, each time the page gives it something. */
export const show = (body: (require: (name: string) => unknown, exports: object) => void) => {
  const holder = document.getElementById("root")
  if (holder === null) return
  const root = createRoot(holder)
  let port: MessagePort | null = null
  const say = (message: FromView) => port?.postMessage(message)
  const tell = () =>
    say({ type: "height", height: Math.ceil(holder.getBoundingClientRect().height) })

  let drawn: (props: Props) => ReactNode
  try {
    const exported: { default?: ComponentType<Props> } = {}
    body((name) => MODULES[name], exported)
    const View = exported.default
    if (typeof View !== "function") throw new Error("It has no component exported by default.")
    drawn = (props) => <View {...props} />
  } catch (error) {
    drawn = () => <Failed error={error} />
  }

  const run = (inputs: unknown = {}) => {
    // An event, when it is the handler of a button itself.
    const given = inputs instanceof Event || (inputs as react.SyntheticEvent)?.nativeEvent
    say({ type: "run", inputs: given ? {} : JSON.parse(JSON.stringify(inputs)) })
  }
  const act = (action: string, input: unknown = {}) =>
    say({ type: "act", action, input: JSON.parse(JSON.stringify(input)) })
  const draw = ({ props, theme }: ToView) => {
    for (const [name, value] of Object.entries(theme.tokens)) {
      document.documentElement.style.setProperty(name, value)
    }
    // Not on the document: a frame of another scheme than its page is painted over a plain color.
    holder.style.colorScheme = theme.dark ? "dark" : "light"
    flushSync(() =>
      root.render(
        <Guard of={props}>
          <Measured tell={tell}>{drawn({ ...props, run, act })}</Measured>
        </Guard>,
      ),
    )
  }

  sayForms()
  sayLinks((href) => say({ type: "open", href }))
  new ResizeObserver(tell).observe(holder)
  window.addEventListener("message", ({ source, data, ports }) => {
    if (source !== parent || data?.type !== "connect" || port !== null) return
    port = ports[0] ?? null
    if (port === null) return
    port.onmessage = ({ data: said }: MessageEvent<{ readonly data: ToView }>) => draw(said.data)
  })
}
