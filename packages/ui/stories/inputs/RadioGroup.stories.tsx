import { Hand, ListChecks, ShieldOff, Zap } from "lucide-react"
import { expect, fn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { RadioGroup } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/RadioGroup",
  component: RadioGroup,
  args: {
    "aria-label": "Autonomy",
    value: "ask" as string | null,
    onChange: fn(),
    options: [
      { value: "ask", label: "Ask me", description: "Before every change.", icon: Hand },
      { value: "auto", label: "Accept edits", description: "Asks for the rest.", icon: Zap },
      {
        value: "plan",
        label: "Plan first",
        description: "A plan, then the code.",
        icon: ListChecks,
      },
      {
        value: "bypass",
        label: "Accept everything",
        disabledReason: "Turned off by the team.",
        icon: ShieldOff,
      },
    ],
  },
  render: (args) => (
    <Hold initial={args.value}>
      {(value, set) => (
        <RadioGroup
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

export const List = meta.story({})

List.test("moves with the arrows", async ({ canvas, args, userEvent }) => {
  canvas.getByRole("radio", { name: /Ask me/ }).focus()
  // Radix moves the focus a moment after the key: it is held until then.
  await userEvent.keyboard("{ArrowDown>}")
  await waitFor(() => expect(canvas.getByRole("radio", { name: /Accept edits/ })).toBeChecked())
  await expect(args.onChange).toHaveBeenCalledWith("auto")
  await userEvent.keyboard("{/ArrowDown}")
})

/** Each choice says what it does: for the ones that matter. */
export const Cards = meta.story({ args: { variant: "cards", columns: 2 } })
export const Horizontal = meta.story({
  args: {
    orientation: "horizontal",
    options: [
      { value: "ask", label: "Day" },
      { value: "auto", label: "Week" },
      { value: "plan", label: "Month" },
    ],
  },
})
export const NothingPicked = meta.story({ args: { value: null } })
export const Disabled = meta.story({ args: { disabled: true } })
