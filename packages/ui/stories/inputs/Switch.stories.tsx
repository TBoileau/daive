import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Switch } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/Switch",
  component: Switch,
  args: { checked: false, onChange: fn(), label: "Notify me" },
  render: (args) => (
    <Hold initial={args.checked}>
      {(checked, set) => (
        <Switch
          {...args}
          checked={checked}
          onChange={(next) => {
            set(next)
            args.onChange(next)
          }}
        />
      )}
    </Hold>
  ),
})

export const Off = meta.story({})

Off.test("turns on, and applies at once", async ({ canvas, args, userEvent }) => {
  const control = canvas.getByRole("switch", { name: "Notify me" })
  await userEvent.click(control)
  await expect(control).toBeChecked()
  await expect(args.onChange).toHaveBeenCalledWith(true)
})

export const On = meta.story({ args: { checked: true } })
export const WithDescription = meta.story({
  args: { checked: true, description: "When something waits for an answer." },
})
/** The change is on its way: it cannot be changed again meanwhile. */
export const Pending = meta.story({ args: { checked: true, pending: true } })
export const DisabledWithReason = meta.story({
  args: { disabledReason: "Turned off by the team." },
})
/** Named elsewhere on the row, to screen readers here. */
export const LabelHidden = meta.story({ args: { labelHidden: true } })
