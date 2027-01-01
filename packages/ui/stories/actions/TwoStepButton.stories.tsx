import { Trash2 } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { TwoStepButton } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Actions/TwoStepButton",
  component: TwoStepButton,
  args: {
    label: "Delete",
    confirmLabel: "Delete?",
    icon: Trash2,
    onConfirm: fn(),
    onAskingChange: fn(),
  },
  argTypes: { icon: iconArg },
})

export const Quiet = meta.story({})

Quiet.test("does it on the second click only", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Delete" }))
  await expect(args.onConfirm).not.toHaveBeenCalled()
  await expect(args.onAskingChange).toHaveBeenLastCalledWith(true)
  await userEvent.click(canvas.getByRole("button", { name: "Delete?" }))
  await expect(args.onConfirm).toHaveBeenCalledOnce()
})

/** Nobody clicks again: it calms down by itself. */
export const CalmsDown = meta.story({ args: { windowMs: 300 } })

CalmsDown.test("forgets the first click", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Delete" }))
  await canvas.findByRole("button", { name: "Delete" }, { timeout: 2000 })
  await expect(args.onConfirm).not.toHaveBeenCalled()
})

export const Danger = meta.story({ args: { variant: "danger", size: "md" } })
export const IconOnly = meta.story({ args: { iconOnly: true } })
export const Pending = meta.story({ args: { pending: true } })
export const DisabledWithReason = meta.story({ args: { disabledReason: "Someone else owns it." } })
