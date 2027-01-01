import { BookOpen, Hand, Zap } from "lucide-react"
import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Select } from "../../src/index.ts"
import { iconArg, MENU_OPEN } from "../support/args.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/Select",
  component: Select,
  args: {
    "aria-label": "Autonomy",
    value: "ask" as string | null,
    onChange: fn(),
    className: "w-60",
    options: [
      { value: "ask", label: "Ask me", icon: Hand },
      { value: "plan", label: "Plan first", icon: BookOpen, description: "A plan, then the code." },
      { value: "auto", label: "Automatic", icon: Zap, disabledReason: "Turned off by the team." },
    ],
  },
  argTypes: { icon: iconArg },
  render: (args) => (
    <Hold initial={args.value}>
      {(value, set) => (
        <Select
          {...args}
          value={value}
          onChange={(next) => {
            set(next)
            args.onChange(next)
          }}
        />
      )}
    </Hold>
  ),
})

export const Default = meta.story({})

Default.test("picks an option from the keyboard", async ({ canvas, args, userEvent }) => {
  canvas.getByRole("combobox").focus()
  await userEvent.keyboard(" ")
  await screen.findByRole("listbox")
  await userEvent.click(await screen.findByRole("option", { name: /Plan first/ }))
  await expect(args.onChange).toHaveBeenCalledWith("plan")
  // The page is back once the list has gone.
  await expect(await canvas.findByRole("combobox")).toHaveTextContent("Plan first")
})

export const Placeholder = meta.story({ args: { value: null, placeholder: "Pick one" } })

/** Opened on load, to see its list. */
export const Opened = meta.story({
  parameters: MENU_OPEN,
  play: async ({ canvas, userEvent }) => {
    canvas.getByRole("combobox").focus()
    await userEvent.keyboard(" ")
    await waitFor(() => expect(screen.getByRole("listbox")).toBeVisible())
  },
})

export const Grouped = meta.story({
  args: {
    value: null,
    placeholder: "Where",
    options: [
      { value: "api", label: "api", group: "Backend" },
      { value: "worker", label: "worker", group: "Backend" },
      { value: "web", label: "web", group: "Frontend" },
    ],
  },
})
export const Invalid = meta.story({ args: { value: null, placeholder: "Required", invalid: true } })
export const Disabled = meta.story({ args: { disabled: true } })
export const Small = meta.story({ args: { size: "sm", icon: Zap } })
