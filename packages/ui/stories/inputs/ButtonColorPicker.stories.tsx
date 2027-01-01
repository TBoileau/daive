import { expect, fn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, ButtonColorPicker } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/ButtonColorPicker",
  component: ButtonColorPicker,
  args: { value: "sky" as string | null, onChange: fn(), "aria-labelledby": "color-label" },
  render: (args) => (
    <Hold initial={args.value}>
      {(value, set) => (
        <div className="flex flex-col items-start gap-3">
          <span id="color-label" className="text-small text-secondary">
            Color of the button
          </span>
          <ButtonColorPicker
            {...args}
            value={value}
            onChange={(next) => {
              set(next)
              args.onChange(next)
            }}
          />
          <Button variant="primary" fill={value}>
            Launch
          </Button>
        </div>
      )}
    </Hold>
  ),
})

export const Default = meta.story({})

Default.test("picks with the arrows", async ({ canvas, args, userEvent }) => {
  canvas.getByRole("radio", { checked: true }).focus()
  // Radix moves the focus a moment after the key: it is held until then.
  await userEvent.keyboard("{ArrowRight>}")
  await waitFor(() => expect(args.onChange).toHaveBeenCalledOnce())
  await userEvent.keyboard("{/ArrowRight}")
})
