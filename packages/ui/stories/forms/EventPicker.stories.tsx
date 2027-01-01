import { Bot, GitMerge } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { EventPicker } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Forms/EventPicker",
  component: EventPicker,
  args: {
    "aria-label": "Events",
    selected: ["mr.opened"] as ReadonlyArray<string>,
    onChange: fn(),
    groups: [
      {
        id: "mr",
        label: "Merge requests",
        icon: GitMerge,
        kinds: [
          {
            value: "mr.opened",
            label: "Opened",
            description: "Someone opens one.",
            fields: [{ name: "branch", type: "string" }],
          },
          { value: "mr.merged", label: "Merged", fields: [] },
        ],
      },
      {
        id: "agent",
        label: "Agents",
        icon: Bot,
        kinds: [{ value: "agent.done", label: "Ended", fields: [] }],
      },
    ],
  },
  render: (args) => (
    <div className="max-w-xl">
      <Hold initial={args.selected}>
        {(selected, set) => (
          <EventPicker
            {...args}
            selected={selected}
            onChange={(next) => {
              set(next)
              args.onChange(next)
            }}
          />
        )}
      </Hold>
    </div>
  ),
})

export const Several = meta.story({})

Several.test("adds one", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("checkbox", { name: /Merged/ }))
  await expect(args.onChange).toHaveBeenCalledWith(["mr.opened", "mr.merged"])
})

export const Single = meta.story({ args: { single: true } })
export const Loading = meta.story({ args: { loading: true, groups: [] } })
