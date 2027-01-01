import { Bot, FileText, Folder, Image, MessagesSquare, Paperclip } from "lucide-react"
import { useState } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Chip, Composer, type ComposerReference, IconButton } from "../../src/index.ts"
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

/** `/` offers what a message may start with. */
export const WithCommands = meta.story({
  args: {
    commands: [
      { name: "review", description: "Review the changes of this branch", hint: "[branch]" },
      { name: "release-notes", description: "Write the notes of the next release" },
      { name: "code-review", description: "Review with more care" },
    ],
    onFiles: fn(),
  },
})

WithCommands.test("completes a command, then sends it", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox")
  await userEvent.type(field, "/rev")
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2))
  await userEvent.keyboard("{Enter}")
  await expect(field).toHaveValue("/review ")
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
  await userEvent.keyboard("main{Enter}")
  await expect(args.onSend).toHaveBeenCalledWith("/review main")
})

WithCommands.test("takes the files pasted", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox")
  await userEvent.click(field)
  const clipboard = new DataTransfer()
  clipboard.items.add(new File(["a"], "a.png", { type: "image/png" }))
  await userEvent.paste(clipboard)
  await expect(args.onFiles).toHaveBeenCalledOnce()
})

WithCommands.test("keeps the text of a spreadsheet", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("textbox"))
  const clipboard = new DataTransfer()
  clipboard.setData("text/plain", "a")
  clipboard.setData("text/html", "<td>a</td>")
  clipboard.items.add(new File(["a"], "cells.png", { type: "image/png" }))
  await userEvent.paste(clipboard)
  await expect(args.onFiles).not.toHaveBeenCalled()
})

/** A draft that opens with the page does not open the list. */
export const DraftOfCommand = meta.story({
  args: { value: "/rev", commands: [{ name: "review" }] },
})

DraftOfCommand.test("waits for the field to be used", async () => {
  await expect(screen.queryByRole("listbox")).toBeNull()
})

const KINDS: ReadonlyArray<ComposerReference> = [
  { text: "agent/", label: "Agents", icon: Bot, more: true },
  { text: "session/", label: "Sessions", icon: MessagesSquare, more: true },
  { text: "src/", label: "src", icon: Folder, more: true },
  { text: "README.md", label: "README.md", icon: FileText },
]
const AGENTS: ReadonlyArray<ComposerReference> = [
  { text: "agent/review", label: "Code review", description: "Reads a change", icon: Bot },
  { text: "agent/notes", label: "Release notes", icon: Bot },
]

/** `@` points at anything: a kind first, then one thing of it. */
export const WithReferences = meta.story({
  render: function Render(args) {
    const [value, setValue] = useState("")
    const [typed, setTyped] = useState<string | null>(null)
    const all = typed?.startsWith("agent/") ? AGENTS : KINDS
    return (
      <Composer
        {...args}
        value={value}
        onChange={setValue}
        onReference={setTyped}
        references={all.filter((one) => one.text.startsWith(typed ?? ""))}
      />
    )
  },
})

WithReferences.test("goes from a kind to one of it", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox")
  await userEvent.type(field, "Ask @ag")
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1))
  await userEvent.keyboard("{Enter}")
  await expect(field).toHaveValue("Ask @agent/")
  await userEvent.click(await screen.findByRole("option", { name: /Code review/ }))
  await expect(field).toHaveValue("Ask @agent/review ")
  await expect(field).toHaveFocus()
  await userEvent.keyboard("to look{Enter}")
  await expect(args.onSend).toHaveBeenCalledWith("Ask @agent/review to look")
})

WithReferences.test("says when nothing goes with it", async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByRole("textbox"), "@zzz")
  await waitFor(() => expect(screen.getByText("Nothing has this name.")).toBeVisible())
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByText("Nothing has this name.")).toBeNull())
})

WithReferences.test("offers again after it was left", async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByRole("textbox"), "@")
  await screen.findByRole("listbox")
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
  await userEvent.keyboard("{Backspace}@")
  // It fades in.
  await waitFor(() => expect(screen.getByRole("listbox")).toBeVisible())
})
