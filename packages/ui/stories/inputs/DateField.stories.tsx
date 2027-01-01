import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { DateField } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/DateField",
  component: DateField,
  args: {
    "aria-label": "Deadline",
    value: "2026-12-14" as string | null,
    onChange: fn(),
    clearable: true,
  },
  argTypes: { ref: { table: { disable: true } } },
  render: (args) => (
    <div className="max-w-60">
      <Hold initial={args.value}>
        {(value, set) => (
          <DateField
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

export const Filled = meta.story({})

Filled.test("is cleared in one click", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button"))
  await expect(args.onChange).toHaveBeenCalledWith(null)
})

export const Empty = meta.story({ args: { value: null } })
export const Invalid = meta.story({ args: { invalid: true } })
export const Disabled = meta.story({ args: { disabled: true } })
