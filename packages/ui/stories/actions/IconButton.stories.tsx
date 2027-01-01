import { Bell, Ellipsis, PanelRight, Settings, Trash2 } from "lucide-react"
import { expect, fn, screen } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { IconButton } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"
import { Hold, Specimens } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Actions/IconButton",
  component: IconButton,
  args: { icon: Settings, label: "Settings", onClick: fn() },
  argTypes: { icon: iconArg, ref: { table: { disable: true } } },
})

export const Ghost = meta.story({})

Ghost.test("is named by its label, in a tooltip too", async ({ canvas, userEvent }) => {
  await userEvent.tab()
  await expect(canvas.getByRole("button", { name: "Settings" })).toHaveFocus()
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("Settings")
})

export const Variants = meta.story({
  render: () => (
    <div className="flex items-center gap-2">
      <IconButton icon={Ellipsis} label="More" />
      <IconButton icon={Settings} label="Settings" variant="secondary" />
      <IconButton icon={Bell} label="Notifications" variant="primary" />
    </div>
  ),
})

export const Sizes = meta.story({
  render: () => (
    <Specimens
      items={(["xs", "sm", "md", "lg"] as const).map((size) => [
        size,
        <IconButton
          key={size}
          size={size}
          icon={Bell}
          label={`Notifications ${size}`}
          variant="secondary"
        />,
      ])}
    />
  ),
})

/** A toggle: what it opens is open. */
export const Pressed = meta.story({
  render: () => (
    <Hold initial={true}>
      {(on, set) => (
        <IconButton icon={PanelRight} label="Side panel" pressed={on} onClick={() => set(!on)} />
      )}
    </Hold>
  ),
})

Pressed.test("says whether it is on", async ({ canvas, userEvent }) => {
  const button = canvas.getByRole("button", { name: "Side panel" })
  await expect(button).toHaveAttribute("aria-pressed", "true")
  await userEvent.click(button)
  await expect(button).toHaveAttribute("aria-pressed", "false")
})

export const WithShortcut = meta.story({
  args: { icon: Bell, label: "Notifications", shortcut: "G N" },
})
export const Pending = meta.story({ args: { pending: true } })
export const DisabledWithReason = meta.story({
  args: { icon: Trash2, label: "Delete", disabledReason: "It is read-only." },
})
