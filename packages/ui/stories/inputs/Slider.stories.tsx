import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Slider } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/Slider",
  component: Slider,
  tags: ["new"],
  args: {
    "aria-label": "Effort" as string | readonly [string, string],
    value: 40 as number | readonly [number, number],
    onChange: fn(),
    onCommit: fn(),
  },
  render: (args) => (
    <div className="w-80 max-w-full py-4">
      <Hold initial={args.value}>
        {(value, set) => (
          <Slider
            {...args}
            value={value}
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

export const Single = meta.story({})

Single.test("moves from the keyboard", async ({ canvas, args, userEvent }) => {
  const thumb = canvas.getByRole("slider", { name: "Effort" })
  thumb.focus()
  await userEvent.keyboard("{ArrowRight}{ArrowRight}")
  await expect(args.onChange).toHaveBeenLastCalledWith(42)
  await userEvent.keyboard("{End}")
  await expect(thumb).toHaveAttribute("aria-valuenow", "100")
})

export const Range = meta.story({
  args: { "aria-label": ["From", "To"], value: [9, 18], min: 0, max: 24, format: (h) => `${h}:00` },
})
export const WithMarks = meta.story({
  args: {
    value: 2,
    min: 1,
    max: 3,
    step: 1,
    marks: [
      { value: 1, label: "Low" },
      { value: 2, label: "Medium" },
      { value: 3, label: "High" },
    ],
  },
})
export const Disabled = meta.story({ args: { disabled: true } })
