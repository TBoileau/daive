import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { RunningNow } from "../../src/index.ts"

const meta = preview.meta({
  title: "Follow/RunningNow",
  component: RunningNow,
  tags: ["new"],
  args: {
    title: "At work",
    empty: "Nothing runs.",
    onStop: fn(),
    items: [
      {
        key: "a",
        title: "Keep the discount when the cart is loaded again",
        href: "#a",
        state: "working",
        doing: "Runs the tests",
        time: "12 min",
      },
      {
        key: "b",
        title: "Review shop#42",
        href: "#b",
        state: "asksPermission",
        doing: "Wants to post a review",
        time: "3 min",
      },
      { key: "c", title: "Triage", href: "#c", state: "working", time: "20 s" },
      { key: "d", title: "Show the delivery date", href: "#d", state: "done" },
    ],
  },
})

export const Default = meta.story({})
Default.test("opens one, and stops one", async ({ canvas, args, userEvent }) => {
  await expect(canvas.getByRole("link", { name: /Triage/ })).toHaveAttribute("href", "#c")
  await userEvent.click(canvas.getByRole("button", { name: "Stop Triage" }))
  await expect(args.onStop).toHaveBeenCalledWith("c")
  await expect(canvas.queryByRole("button", { name: /Show the delivery date/ })).toBeNull()
})
export const ReadOnly = meta.story({ args: { onStop: undefined } })
export const Empty = meta.story({ args: { items: [] } })
export const Narrow = meta.story({
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
})
