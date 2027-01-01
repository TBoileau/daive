import { CirclePause, Pause } from "lucide-react"
import { expect, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, LimitButton, LimitsPanel, Popover } from "../../src/index.ts"
import { noControl } from "../support/args.ts"

const meta = preview.meta({
  title: "Data display/LimitsPanel",
  component: LimitsPanel,
  tags: ["new"],
  args: {
    title: "Claude usage",
    plan: "Max 20x",
    windows: [
      { key: "5h", label: "Session", share: 0.34, elapsed: 0.52, resets: "Resets in 2 h 24" },
      { key: "7d", label: "Week", share: 0.81, elapsed: 0.43, resets: "Resets Thursday at 09:00" },
      { key: "opus", label: "Week, largest model", share: 0.12, elapsed: 0.43 },
    ],
    note: "At this pace, the week ends on Wednesday at 16:40.",
    spendersTitle: "Who used it, this week",
    spenders: [
      { key: "a", label: "Code review", kind: "Agent", share: 0.46, href: "#review" },
      { key: "b", label: "Fix the redirect after login", kind: "Session", share: 0.31 },
      { key: "c", label: "Others", share: 0.23 },
    ],
    actions: (
      <Button size="sm" icon={CirclePause}>
        Hold what starts alone
      </Button>
    ),
  },
  argTypes: { actions: noControl, note: { control: "text" } },
  decorators: [
    (Story) => (
      <div className="w-96 max-w-full rounded-2xl border border-default bg-overlay">
        <Story />
      </div>
    ),
  ],
})

export const Default = meta.story({})

Default.test("says each limit in words", async ({ canvas }) => {
  await expect(canvas.getByRole("meter", { name: "Week" })).toHaveAttribute(
    "aria-valuetext",
    "81% used",
  )
  await expect(canvas.getByRole("link", { name: /Code review/ })).toBeVisible()
})

export const Reached = meta.story({
  args: {
    windows: [{ key: "5h", label: "Session", share: 1, resets: "Resets in 12 min" }],
    note: undefined,
    spenders: [],
    actions: undefined,
  },
})

/** What opens it, in the bar on the right. */
export const Buttons = meta.story({
  decorators: [
    (Story) => (
      <div className="flex gap-4 rounded-2xl bg-canvas p-6">
        <Story />
      </div>
    ),
  ],
  render: (args) => (
    <>
      <Popover
        focusPanel
        align="start"
        className="w-96"
        aria-label="Claude usage"
        trigger={<LimitButton label="Claude usage" share={0.34} others={0.81} />}
      >
        <LimitsPanel {...args} />
      </Popover>
      <LimitButton label="Near its end" share={0.78} />
      <LimitButton label="Reached" share={1} />
      <LimitButton label="Held" share={0.42} icon={Pause} />
      <LimitButton label="Not known" share={null} />
    </>
  ),
})

Buttons.test("opens the panel", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Claude usage, 34% used" }))
  await waitFor(() => expect(screen.getByRole("heading", { name: "Claude usage" })).toBeVisible())
})
