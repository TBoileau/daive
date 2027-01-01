import { GitMerge } from "lucide-react"
import { expect, fn, screen } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { SplitButton } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const squash = fn()

const meta = preview.meta({
  title: "Actions/SplitButton",
  component: SplitButton,
  tags: ["new"],
  args: {
    children: "Merge",
    icon: GitMerge,
    onClick: fn(),
    menuLabel: "Other ways to merge",
    items: [
      { key: "squash", label: "Squash and merge", description: "One commit", onSelect: squash },
      { key: "rebase", label: "Rebase and merge", description: "No merge commit" },
    ],
  },
  argTypes: { icon: iconArg, iconEnd: iconArg },
  beforeEach: () => {
    squash.mockClear()
  },
})

export const Primary = meta.story({ args: { variant: "primary" } })

Primary.test(
  "does the usual thing, or another from its menu",
  async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Merge" }))
    await expect(args.onClick).toHaveBeenCalledOnce()
    await userEvent.click(canvas.getByRole("button", { name: "Other ways to merge" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: /Squash and merge/ }))
    await expect(squash).toHaveBeenCalledOnce()
    await canvas.findByRole("button", { name: "Merge" })
  },
)

export const Secondary = meta.story({ args: { variant: "secondary" } })
export const Small = meta.story({ args: { size: "sm" } })

/** Its arrow goes with it: the variants are not possible either. */
export const DisabledWithReason = meta.story({ args: { disabledReason: "A check is running." } })

DisabledWithReason.test("keeps its menu closed", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Other ways to merge" }))
  await expect(screen.queryByRole("menu")).toBeNull()
})
