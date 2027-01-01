import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Textarea } from "../../src/index.ts"
import { SAMPLE_CODE } from "../support/samples.ts"

const meta = preview.meta({
  title: "Inputs/Textarea",
  component: Textarea,
  args: { "aria-label": "Instructions", placeholder: "What should be done?", onChange: fn() },
  argTypes: { ref: { table: { disable: true } } },
  decorators: [
    (Story) => (
      <div className="max-w-lg">
        <Story />
      </div>
    ),
  ],
})

export const Empty = meta.story({})

/** Grows with what is typed, up to a number of lines. */
export const Autosize = meta.story({ args: { autosize: { minRows: 2, maxRows: 6 } } })

Autosize.test("grows with its text", async ({ canvas, userEvent }) => {
  const field = canvas.getByRole("textbox")
  const before = field.offsetHeight
  await userEvent.type(field, "one{Enter}two{Enter}three{Enter}four")
  await expect(field.offsetHeight).toBeGreaterThan(before)
})

export const Mono = meta.story({ args: { mono: true, rows: 5, defaultValue: SAMPLE_CODE } })
export const Invalid = meta.story({ args: { invalid: true, defaultValue: "Too short" } })
export const Disabled = meta.story({ args: { disabled: true, defaultValue: "Written already" } })
