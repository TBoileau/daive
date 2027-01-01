import { MessagesSquare, Sparkles } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { RailButton, StateMark } from "../../src/index.ts"
import { iconArg, noControl } from "../support/args.ts"

const meta = preview.meta({
  title: "Layout/RailButton",
  component: RailButton,
  tags: ["new"],
  args: { label: "Sessions", icon: MessagesSquare, onClick: fn() },
  argTypes: {
    icon: iconArg,
    mark: noControl,
    children: noControl,
    ref: { table: { disable: true } },
  },
})

export const Default = meta.story({})

Default.test("is named, and pressed", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Sessions" }))
  await expect(args.onClick).toHaveBeenCalledOnce()
})

export const WithCount = meta.story({
  args: { count: { value: 3, tone: "accent", label: "3 under way" } },
})

WithCount.test("says what its number counts", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Sessions, 3 under way" })).toBeVisible()
})

export const Waiting = meta.story({
  args: { look: "waiting", count: { value: 1, tone: "waiting", label: "1 waits for me" } },
})
export const Working = meta.story({ args: { working: true } })
/** The assistant's, with the state of its conversation on its corner. */
export const Assistant = meta.story({
  args: {
    label: "Dave",
    icon: Sparkles,
    look: "brand",
    mark: <StateMark state="asksQuestion" iconOnly />,
  },
})
