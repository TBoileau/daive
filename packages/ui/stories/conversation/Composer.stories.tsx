import { Image, Paperclip } from "lucide-react"
import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Chip, Composer, IconButton } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Conversation/Composer",
  component: Composer,
  tags: ["new"],
  args: {
    value: "",
    onChange: fn(),
    onSend: fn(),
    onStop: fn(),
    placeholder: "Ask for something",
    tools: <IconButton icon={Paperclip} label="Attach a file" size="sm" />,
  },
  argTypes: { ref: { table: { disable: true } } },
  render: function Render(args) {
    const [stopped, setStopped] = useState(false)
    return (
      <div className="max-w-2xl">
        <Hold initial={args.value}>
          {(value, set) => (
            <Composer
              {...args}
              busy={args.busy === true && !stopped}
              onStop={() => {
                setStopped(true)
                args.onStop?.()
              }}
              value={value}
              onChange={(next) => {
                set(next)
                args.onChange(next)
              }}
              onSend={(text) => {
                set("")
                args.onSend(text)
              }}
            />
          )}
        </Hold>
      </div>
    )
  },
})

export const Empty = meta.story({})

Empty.test("sends with Enter, breaks a line with Shift", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox")
  await userEvent.type(field, "one{Shift>}{Enter}{/Shift}two{Enter}")
  await expect(args.onSend).toHaveBeenCalledWith("one\ntwo")
  await expect(field).toHaveValue("")
})

export const Written = meta.story({ args: { value: "Fix the redirect after login" } })
export const WithAttachments = meta.story({
  args: {
    value: "Make it look like this",
    attachments: (
      <Chip icon={Image} onRemove={() => {}} removeLabel="Remove mockup.png">
        mockup.png
      </Chip>
    ),
  },
})
/** It answers: what is typed waits, and it can be stopped. */
export const Busy = meta.story({ args: { busy: true } })

Busy.test("stops the answer", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /stop/i }))
  await expect(args.onStop).toHaveBeenCalledOnce()
})

export const DisabledWithReason = meta.story({
  args: { value: "Hello", disabledReason: "The connection is lost." },
})

Busy.test("stopping never sends the draft", async ({ canvas, args, userEvent }) => {
  await userEvent.type(canvas.getByRole("textbox"), "my draft")
  await userEvent.click(canvas.getByRole("button", { name: /stop/i }))
  await expect(args.onStop).toHaveBeenCalledOnce()
  await expect(args.onSend).not.toHaveBeenCalled()
  await expect(canvas.getByRole("textbox")).toHaveValue("my draft")
})
