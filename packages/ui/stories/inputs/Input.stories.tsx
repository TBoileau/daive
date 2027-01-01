import { Search } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Input, KeyCombo } from "../../src/index.ts"
import { Specimens } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/Input",
  component: Input,
  args: { "aria-label": "Branch", placeholder: "feat/login-redirect", onChange: fn() },
  argTypes: { ref: { table: { disable: true } } },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
})

export const Empty = meta.story({})

Empty.test("is typed in", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox", { name: "Branch" })
  await userEvent.type(field, "main")
  await expect(field).toHaveValue("main")
  await expect(args.onChange).toHaveBeenCalledTimes(4)
})

export const Filled = meta.story({ args: { defaultValue: "feat/login-redirect" } })
export const WithSlots = meta.story({
  args: {
    "aria-label": "Search",
    placeholder: "Name, branch, label",
    leading: <Search aria-hidden />,
    trailing: <KeyCombo keys="/" />,
  },
})
export const Invalid = meta.story({ args: { defaultValue: "feat/login redirect", invalid: true } })

Invalid.test("tells it is wrong", async ({ canvas }) => {
  await expect(canvas.getByRole("textbox")).toBeInvalid()
})

/** Its value is being read from somewhere else. */
export const Reading = meta.story({ args: { defaultValue: "main", state: "reading" } })
export const Disabled = meta.story({ args: { defaultValue: "main", disabled: true } })
export const Sizes = meta.story({
  render: () => (
    <Specimens
      column
      items={(["sm", "md", "lg"] as const).map((size) => [
        size,
        <Input key={size} size={size} aria-label={`Branch ${size}`} defaultValue="main" />,
      ])}
    />
  ),
})
