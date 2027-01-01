import { Flag, Rocket, ShoppingCart } from "lucide-react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { SpaceButton } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Layout/SpaceButton",
  component: SpaceButton,
  tags: ["new"],
  args: { label: "Checkout", href: "#checkout", icon: ShoppingCart, color: "teal" },
  argTypes: {
    icon: iconArg,
    state: { control: "select", options: ["quiet", "working", "waiting", "standby"] },
  },
})

export const Default = meta.story({})
export const Current = meta.story({ args: { current: true } })
Current.test("is a link that says it is the one shown", async ({ canvas }) => {
  const link = canvas.getByRole("link", { name: "Checkout" })
  await expect(link).toHaveAttribute("href", "#checkout")
  await expect(link).toHaveAttribute("aria-current", "page")
})

export const Working = meta.story({
  args: { state: "working", count: { value: 2, label: "2 to review" } },
})
export const Waiting = meta.story({
  args: { state: "waiting", count: { value: 1, label: "1 request" } },
})
Waiting.test("says its state and its number in words", async ({ canvas }) => {
  await expect(
    canvas.getByRole("link", { name: "Checkout, waiting for me, 1 request" }),
  ).toBeVisible()
})
export const Standby = meta.story({ args: { state: "standby" } })

/** Several of them, as the bar shows them. */
export const InTheBar = meta.story({
  render: () => (
    <nav aria-label="Spaces" className="flex w-14 flex-col items-center gap-3 bg-canvas py-3">
      <SpaceButton
        label="Checkout"
        href="#a"
        icon={ShoppingCart}
        color="teal"
        state="waiting"
        current
        count={{ value: 3, label: "3 requests" }}
      />
      <SpaceButton label="Release" href="#b" icon={Rocket} color="orange" state="working" />
      <SpaceButton
        label="Reviews"
        href="#c"
        icon={Flag}
        color="pink"
        count={{ value: 12, label: "12 to review" }}
      />
      <SpaceButton label="Later" href="#d" icon={Flag} color="blue" state="standby" />
    </nav>
  ),
})
