import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { IconPicker } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/IconPicker",
  component: IconPicker,
  args: {
    value: "git-branch" as string | null,
    onChange: fn(),
    "aria-labelledby": "icon-label",
  },
  render: (args) => (
    <div className="flex flex-col items-start gap-1.5">
      <span id="icon-label" className="text-small text-secondary">
        Icon
      </span>
      <Hold initial={args.value}>
        {(value, set) => (
          <IconPicker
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

export const Default = meta.story({})

Default.test("finds an icon by another word for it", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button"))
  await userEvent.keyboard("rocket{Enter}")
  await expect(args.onChange).toHaveBeenCalledWith("rocket")
})

export const Opened = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"))
    await waitFor(() => expect(screen.getByRole("dialog")).toBeVisible())
  },
})
export const Small = meta.story({ args: { size: "sm", value: null } })
