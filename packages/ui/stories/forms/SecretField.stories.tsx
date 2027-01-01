import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { SecretField } from "../../src/index.ts"
import { DAY, NOW } from "../support/args.ts"

const meta = preview.meta({
  title: "Forms/SecretField",
  component: SecretField,
  args: {
    "aria-label": "Token",
    status: { set: false, hint: null, updatedAt: null },
    onSave: fn(async () => {}),
    onClear: fn(async () => {}),
  },
  decorators: [
    (Story) => (
      <div className="max-w-lg">
        <Story />
      </div>
    ),
  ],
})

/** Written, never read back: only its last characters are known. */
export const Unset = meta.story({})

Unset.test("is saved, and never shown", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByLabelText("Token")
  await expect(field).toHaveAttribute("type", "password")
  await userEvent.type(field, "sample-value")
  await userEvent.click(canvas.getByRole("button", { name: /save/i }))
  await expect(args.onSave).toHaveBeenCalledWith("sample-value")
})

export const Kept = meta.story({
  args: { status: { set: true, hint: "4f2a", updatedAt: NOW - 3 * DAY } },
})
export const RefusedOnSave = meta.story({
  args: {
    onSave: async () => {
      throw new Error("refused")
    },
    describeError: () => "The server refused this token.",
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Token"), "sample-value")
    await userEvent.click(canvas.getByRole("button", { name: /save/i }))
    await expect(await canvas.findByText("The server refused this token.")).toBeVisible()
  },
})
