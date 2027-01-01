import { Bug, GitMerge, TriangleAlert } from "lucide-react"
import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { FilterButton } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Actions/FilterButton",
  component: FilterButton,
  args: { label: "Merge requests", count: 12, active: false, onClick: fn() },
  argTypes: { icon: iconArg },
})

export const Off = meta.story({ args: { icon: GitMerge } })
export const On = meta.story({ args: { icon: GitMerge, active: true } })
export const OfFailures = meta.story({ args: { label: "Failed", count: 2, danger: true } })
export const WithHint = meta.story({ args: { hint: "Open, and not a draft" } })

/** A row of them above a list: one at a time. */
export const Group = meta.story({
  render: function Group() {
    const [on, setOn] = useState("all")
    return (
      <div className="flex flex-wrap gap-2">
        <FilterButton label="All" count={15} active={on === "all"} onClick={() => setOn("all")} />
        <FilterButton
          label="Merge requests"
          icon={GitMerge}
          count={9}
          active={on === "mr"}
          onClick={() => setOn("mr")}
        />
        <FilterButton
          label="Issues"
          icon={Bug}
          count={4}
          active={on === "issue"}
          onClick={() => setOn("issue")}
        />
        <FilterButton
          label="Failed"
          icon={TriangleAlert}
          count={2}
          danger
          active={on === "failed"}
          onClick={() => setOn("failed")}
        />
      </div>
    )
  },
})

Group.test("says which one is on", async ({ canvas, userEvent }) => {
  const issues = canvas.getByRole("button", { name: /Issues/ })
  await userEvent.click(issues)
  await expect(issues).toHaveAttribute("aria-pressed", "true")
  await expect(canvas.getByRole("button", { name: /All/ })).toHaveAttribute("aria-pressed", "false")
})
