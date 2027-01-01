import { Archive, GitMerge, Play, Plus, Trash2, Zap } from "lucide-react"
import { useState } from "react"
import { expect, fn, screen } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { BUTTON_COLORS, Button } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"
import { Specimens } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Actions/Button",
  component: Button,
  args: { children: "Save changes", onClick: fn() },
  argTypes: { icon: iconArg, iconEnd: iconArg, ref: { table: { disable: true } } },
})

export const Primary = meta.story({ args: { variant: "primary" } })

Primary.test("calls its handler once per click", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Save changes" }))
  await expect(args.onClick).toHaveBeenCalledOnce()
})

Primary.test("is used from the keyboard", async ({ canvas, args, userEvent }) => {
  await userEvent.tab()
  await expect(canvas.getByRole("button")).toHaveFocus()
  await userEvent.keyboard("{Enter} ")
  await expect(args.onClick).toHaveBeenCalledTimes(2)
})

export const Secondary = meta.story({})

/** Every look. At most one primary per view; the destructive ones ask for a confirmation. */
export const Variants = meta.story({
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="primary" icon={Play}>
        Launch
      </Button>
      <Button icon={Plus}>New session</Button>
      <Button variant="ghost" icon={Archive}>
        Archive
      </Button>
      <Button variant="danger" icon={Trash2}>
        Delete
      </Button>
      <Button variant="danger-solid">Delete for good</Button>
      <Button variant="success-solid">Allow</Button>
      <Button variant="link" href="#docs">
        Read the docs
      </Button>
    </div>
  ),
})

export const Sizes = meta.story({
  render: () => (
    <Specimens
      items={(["sm", "md", "lg"] as const).map((size) => [
        size,
        <Button key={size} size={size} variant="primary" icon={Zap} iconEnd={GitMerge}>
          Merge
        </Button>,
      ])}
    />
  ),
})

/** An action may bring its own color; each keeps a label of 4.5:1 at least in both themes. */
export const Fills = meta.story({
  render: () => (
    <div className="flex flex-wrap gap-2">
      {BUTTON_COLORS.map(({ name }) => (
        <Button key={name} variant="primary" fill={name}>
          {name}
        </Button>
      ))}
    </div>
  ),
})

/** Working: a spinner takes the icon's place and clicks are ignored. */
export const Pending = meta.story({ args: { variant: "primary", icon: Play, pending: true } })

Pending.test("ignores clicks while it works", async ({ canvas, args, userEvent }) => {
  const button = canvas.getByRole("button")
  await expect(button).toHaveAttribute("aria-busy", "true")
  await userEvent.click(button)
  await expect(args.onClick).not.toHaveBeenCalled()
})

/** Cannot be used, and says why: it stays reachable, the reason is in its tooltip. */
export const DisabledWithReason = meta.story({
  args: { variant: "primary", disabledReason: "Pick a folder first." },
})

DisabledWithReason.test("says why to everyone", async ({ canvas, args, userEvent }) => {
  const button = canvas.getByRole("button")
  await userEvent.tab()
  await expect(button).toHaveFocus()
  await expect(button).toHaveAccessibleDescription("Pick a folder first.")
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("Pick a folder first.")
  await userEvent.keyboard("{Enter}")
  await expect(args.onClick).not.toHaveBeenCalled()
})

export const Disabled = meta.story({ args: { disabled: true } })

/** The page binds the keys; the button only shows them. */
export const WithShortcut = meta.story({
  args: { variant: "primary", shortcut: "Mod+S", showShortcut: true },
})

export const AsLink = meta.story({ args: { href: "#somewhere", children: "Open the report" } })

AsLink.test("is a link", async ({ canvas }) => {
  await expect(canvas.getByRole("link")).toHaveAttribute("href", "#somewhere")
})

/** A reason that comes while one is on the button: it stays the same button. */
export const ReasonThatComes = meta.story({
  render: function Render() {
    const [saving, setSaving] = useState(false)
    return (
      <Button
        disabledReason={saving ? "It is being saved." : undefined}
        onClick={() => setSaving(true)}
      >
        Save
      </Button>
    )
  },
})

ReasonThatComes.test("keeps the focus", async ({ canvas, userEvent }) => {
  const button = canvas.getByRole("button", { name: "Save" })
  await userEvent.click(button)
  await expect(button).toHaveAttribute("aria-disabled", "true")
  await expect(button).toHaveFocus()
})
