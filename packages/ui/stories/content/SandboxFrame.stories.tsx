import { expect, fn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { SandboxFrame } from "../../src/index.ts"

const HTML = `<!doctype html><html lang="en"><title>Card</title><body style="font:14px system-ui;color:#555;background:#fff">
<p id="name">Nothing yet</p>
<a href="about:blank">Leave</a>
<script>
  addEventListener("message", ({ data: first, ports: [port] }) => {
    if (first.type !== "connect") return
    port.onmessage = ({ data: { data } }) => {
      document.getElementById("name").textContent = data.name
      port.postMessage({ type: "height", height: 64 })
      let blocked = false
      try { parent.document.title } catch { blocked = true }
      port.postMessage({ type: "said", name: data.name, blocked })
    }
  })
</script></body></html>`

const meta = preview.meta({
  title: "Content/SandboxFrame",
  component: SandboxFrame,
  tags: ["new"],
  args: { title: "Preview", html: HTML, data: { name: "Ana" }, onMessage: fn() },
})

/** Code written elsewhere, drawn with data of the app and no access to it. */
export const Default = meta.story({})

Default.test("gets its data, takes its height, reads nothing", async ({ canvas, args }) => {
  await waitFor(() =>
    expect(args.onMessage).toHaveBeenCalledWith({ type: "said", name: "Ana", blocked: true }),
  )
  await waitFor(() => expect(canvas.getByTitle("Preview").getBoundingClientRect().height).toBe(64))
})

Default.test("comes back when it is moved", async ({ canvas, args }) => {
  await waitFor(() => expect(args.onMessage).toHaveBeenCalledOnce())
  const frame = canvas.getByTitle("Preview")
  // A list that is ordered again moves its nodes, which loads a frame again.
  frame.parentElement?.append(frame)
  await waitFor(() => expect(args.onMessage).toHaveBeenCalledTimes(2))
})
