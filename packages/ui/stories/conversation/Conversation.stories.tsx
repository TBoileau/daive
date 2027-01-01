import { useState } from "react"
import { expect, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, Composer, Conversation, Message } from "../../src/index.ts"

const meta = preview.meta({
  title: "Conversation/Conversation",
  component: Conversation,
  tags: ["new"],
  args: { children: null, "aria-label": "Conversation" },
  parameters: { controls: { disable: true } },
  render: function Render(args) {
    const [messages, setMessages] = useState<ReadonlyArray<string>>(
      Array.from({ length: 12 }, (_, index) => `Message number ${index + 1}`),
    )
    const [draft, setDraft] = useState("")
    return (
      <div className="flex h-[480px] max-w-2xl flex-col rounded-xl border border-default">
        <div className="border-b border-subtle p-2">
          <Button
            size="sm"
            onClick={() => setMessages((all) => [...all, `Message number ${all.length + 1}`])}
          >
            Receive a message
          </Button>
        </div>
        <Conversation
          {...args}
          footer={
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={(text) => {
                setMessages((all) => [...all, text])
                setDraft("")
              }}
              placeholder="Answer"
            />
          }
        >
          {messages.map((text, index) => (
            <Message
              key={`${index}-${text}`}
              from={index % 2 === 0 ? "user" : "assistant"}
              author={index % 2 === 0 ? "Ana" : "Daive"}
            >
              {text}
            </Message>
          ))}
        </Conversation>
      </div>
    )
  },
})

/** Stays at the end as it grows, unless one reads further up. */
export const Default = meta.story({})

Default.test("follows, lets one read above, and comes back", async ({ canvas, userEvent }) => {
  const log = canvas.getByRole("log")
  const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40
  await waitFor(() => expect(atEnd()).toBe(true))
  await userEvent.click(canvas.getByRole("button", { name: "Receive a message" }))
  await waitFor(() => expect(atEnd()).toBe(true))
  log.scrollTop = 0
  await userEvent.click(await canvas.findByRole("button", { name: /latest/i }))
  await waitFor(() => expect(atEnd()).toBe(true))
})

Default.test("lets go at the smallest move up", async ({ canvas, userEvent }) => {
  const log = canvas.getByRole("log")
  const gap = () => log.scrollHeight - log.scrollTop - log.clientHeight
  await waitFor(() => expect(gap()).toBeLessThan(2))
  log.scrollTop -= 10
  await canvas.findByRole("button", { name: /latest/i })
  await userEvent.click(canvas.getByRole("button", { name: "Receive a message" }))
  await waitFor(() => expect(gap()).toBeGreaterThan(20))
})

Default.test("keeps the focus on the way back", async ({ canvas, userEvent }) => {
  const log = canvas.getByRole("log")
  await waitFor(() => expect(log.scrollTop).toBeGreaterThan(0))
  log.scrollTop = 0
  const back = await canvas.findByRole("button", { name: /latest/i })
  back.focus()
  await userEvent.keyboard("{Enter}")
  await expect(log).toHaveFocus()
})
