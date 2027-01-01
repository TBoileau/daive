import { CircleCheck, GitMerge, MessageSquare, Rocket } from "lucide-react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { RelativeTime, Timeline } from "../../src/index.ts"
import { HOUR, MINUTE, NOW } from "../support/args.ts"

const meta = preview.meta({
  title: "Data display/Timeline",
  component: Timeline,
  tags: ["new"],
  args: {
    "aria-label": "What happened",
    items: [
      {
        key: "deploy",
        icon: Rocket,
        tone: "working",
        title: "Deploying to staging",
        time: <RelativeTime at={NOW - 20_000} />,
      },
      {
        key: "merge",
        icon: GitMerge,
        tone: "success",
        title: "Merged into main",
        time: <RelativeTime at={NOW - 4 * MINUTE} />,
      },
      {
        key: "review",
        icon: MessageSquare,
        title: "Ana left two comments",
        time: <RelativeTime at={NOW - 3 * HOUR} />,
        children: "The redirect keeps the query now. One name to change.",
      },
      { key: "tests", icon: CircleCheck, tone: "success", title: "418 tests passed" },
    ],
  },
})

export const Default = meta.story({})

Default.test("is an ordered list", async ({ canvas }) => {
  await expect(canvas.getByRole("list", { name: "What happened" })).toBeVisible()
  await expect(canvas.getAllByRole("listitem")).toHaveLength(4)
})

export const DotsOnly = meta.story({
  args: {
    items: [
      { key: "a", tone: "success", title: "Created" },
      { key: "b", tone: "danger", title: "Tests failed" },
      { key: "c", title: "Waiting" },
    ],
  },
})
