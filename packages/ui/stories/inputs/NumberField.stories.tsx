import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { NumberField } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/NumberField",
  component: NumberField,
  tags: ["new"],
  args: { "aria-label": "Timeout", value: 30 as number | null, onChange: fn(), min: 5, max: 60 },
  argTypes: { ref: { table: { disable: true } } },
  render: (args) => (
    <div className="w-44">
      <Hold initial={args.value}>
        {(value, set) => (
          <NumberField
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

export const Default = meta.story({ args: { unit: "s" } })

Default.test("steps with the arrows, within its bounds", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("spinbutton", { name: "Timeout" })
  field.focus()
  await userEvent.keyboard("{ArrowUp}")
  await expect(args.onChange).toHaveBeenLastCalledWith(31)
  await userEvent.clear(field)
  await userEvent.type(field, "59")
  await userEvent.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}")
  await expect(args.onChange).toHaveBeenLastCalledWith(60)
})

export const Empty = meta.story({ args: { value: null, placeholder: "No limit" } })
export const Decimals = meta.story({ args: { value: 0.3, min: 0, max: 1, step: 0.1 } })

Decimals.test("adds tenths without leftovers", async ({ canvas, args, userEvent }) => {
  canvas.getByRole("spinbutton").focus()
  await userEvent.keyboard("{ArrowUp}")
  await expect(args.onChange).toHaveBeenLastCalledWith(0.4)
})

export const Invalid = meta.story({ args: { value: 3, invalid: true } })
export const Disabled = meta.story({ args: { disabled: true } })

Default.test("is inside its bounds once sent with Enter", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("spinbutton", { name: "Timeout" })
  await userEvent.clear(field)
  await userEvent.type(field, "500{Enter}")
  await expect(args.onChange).toHaveBeenLastCalledWith(60)
  await expect(field).toHaveValue("60")
})
