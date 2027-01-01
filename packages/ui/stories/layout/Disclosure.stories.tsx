import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Disclosure } from "../../src/index.ts"

const meta = preview.meta({
  title: "Layout/Disclosure",
  component: Disclosure,
  args: {
    title: "See the full call",
    meta: "3 parameters",
    onOpenChange: fn(),
    children: <p className="text-body text-secondary">What was hidden.</p>,
  },
})

export const Closed = meta.story({})

Closed.test("opens and closes", async ({ canvas, args, userEvent }) => {
  const button = canvas.getByRole("button", { name: /See the full call/ })
  await expect(button).toHaveAttribute("aria-expanded", "false")
  await userEvent.click(button)
  await expect(button).toHaveAttribute("aria-expanded", "true")
  await expect(canvas.getByText("What was hidden.")).toBeVisible()
  await expect(args.onOpenChange).toHaveBeenCalledWith(true)
})

export const Opened = meta.story({ args: { defaultOpen: true } })
/** Remembers, in this browser, how it was left. */
export const Persisted = meta.story({ args: { persistKey: "story-disclosure" } })
