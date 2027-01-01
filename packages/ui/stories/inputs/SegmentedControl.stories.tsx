import { Columns3, Hand, LayoutGrid, List as ListIcon, Moon, Sun } from "lucide-react"
import { expect, fn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { SegmentedControl } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/SegmentedControl",
  component: SegmentedControl,
  args: {
    "aria-label": "Shown",
    value: "all" as string,
    onChange: fn(),
    options: [
      { value: "all", label: "All", count: 12 },
      { value: "waiting", label: "Waiting", count: 3, icon: Hand },
      { value: "running", label: "Running", count: 2 },
    ],
  },
  render: (args) => (
    <Hold initial={args.value}>
      {(value, set) => (
        <SegmentedControl
          {...args}
          value={value}
          onChange={(next) => {
            set(next)
            args.onChange(next)
          }}
        />
      )}
    </Hold>
  ),
})

/** The thumb slides to the one picked. */
export const Default = meta.story({})

Default.test("picks with a click or the arrows", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("radio", { name: /Waiting/ }))
  await expect(canvas.getByRole("radio", { name: /Waiting/ })).toBeChecked()
  await userEvent.keyboard("{ArrowRight}")
  await waitFor(() => expect(canvas.getByRole("radio", { name: /Running/ })).toHaveFocus())
  await userEvent.keyboard(" ")
  await expect(args.onChange).toHaveBeenLastCalledWith("running")
})

export const Small = meta.story({ args: { size: "sm" } })
export const Fill = meta.story({
  args: { fill: true },
  decorators: [
    (Story) => (
      <div className="w-[520px] max-w-full">
        <Story />
      </div>
    ),
  ],
})
export const IconsOnly = meta.story({
  args: {
    "aria-label": "Layout",
    value: "list",
    options: [
      { value: "list", label: "List", icon: ListIcon, iconOnly: true },
      { value: "board", label: "Board", icon: Columns3, iconOnly: true },
      { value: "grid", label: "Grid", icon: LayoutGrid, iconOnly: true },
    ],
  },
})
export const Theme = meta.story({
  args: {
    "aria-label": "Theme",
    value: "light",
    options: [
      { value: "light", label: "Light", icon: Sun },
      { value: "dark", label: "Dark", icon: Moon },
      { value: "system", label: "System", disabled: true },
    ],
  },
})
