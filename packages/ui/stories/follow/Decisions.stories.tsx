import { expect, fn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Decisions } from "../../src/index.ts"

const meta = preview.meta({
  title: "Follow/Decisions",
  component: Decisions,
  tags: ["new"],
  args: {
    title: "Decided without me",
    since: "Since 14:20",
    decisions: [
      {
        key: "a",
        title: "Kept the old column for one release",
        reason: "Removing it now would break the version that still runs.",
        about: { label: "Session: Keep the discount", href: "#a" },
        time: "14:32",
      },
      {
        key: "b",
        title: "Ran the failed tests again",
        reason: "One of them had waited too long for the network.",
        time: "15:04",
        correction: "Tell me when it happens twice.",
      },
    ],
    onCorrect: fn(async () => true),
    onSeen: fn(),
  },
})

export const Default = meta.story({})
Default.test("is corrected with words", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /Correct: Kept the old column/ }))
  await userEvent.keyboard("Remove it now{Enter}")
  await expect(args.onCorrect).toHaveBeenCalledWith("a", "Remove it now")
  await waitFor(() => expect(canvas.queryByRole("textbox")).toBeNull())
  await expect(canvas.getByRole("button", { name: /Correct: Kept the old column/ })).toHaveFocus()
})
Default.test("goes once it is read", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "I have read them" }))
  await expect(args.onSeen).toHaveBeenCalledWith(["a", "b"])
})

/** What was typed stays: nothing was sent. */
export const NotSent = meta.story({ args: { onCorrect: fn(async () => false) } })
NotSent.test("keeps what was typed", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /Correct: Kept the old column/ }))
  await userEvent.keyboard("Remove it now{Enter}")
  await expect(canvas.getByRole("textbox")).toHaveValue("Remove it now")
})
