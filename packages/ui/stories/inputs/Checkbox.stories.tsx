import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Checkbox } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/Checkbox",
  component: Checkbox,
  args: { checked: false, onChange: fn(), label: "Keep the working folder" },
  render: (args) => (
    <Hold initial={args.checked}>
      {(checked, set) => (
        <Checkbox
          {...args}
          checked={checked}
          onChange={(next) => {
            set(next)
            args.onChange(next)
          }}
        />
      )}
    </Hold>
  ),
})

export const Unchecked = meta.story({})

Unchecked.test("is checked by its label and by Space", async ({ canvas, args, userEvent }) => {
  const box = canvas.getByRole("checkbox", { name: "Keep the working folder" })
  await userEvent.click(canvas.getByText("Keep the working folder"))
  await expect(box).toBeChecked()
  box.focus()
  await userEvent.keyboard(" ")
  await expect(box).not.toBeChecked()
  await expect(args.onChange).toHaveBeenCalledTimes(2)
})

export const Checked = meta.story({ args: { checked: true } })
export const Indeterminate = meta.story({ args: { checked: "indeterminate" } })
export const WithDescription = meta.story({
  args: { checked: true, description: "It stays on the disk once the work is merged." },
})
export const DisabledWithReason = meta.story({
  args: { disabledReason: "Set by the team's policy." },
})

/** One box for all of them: half on when some are. */
export const SelectAll = meta.story({
  render: function SelectAll() {
    const names = ["api", "web", "docs"]
    const [on, setOn] = useState<ReadonlyArray<string>>(["api"])
    return (
      <div className="flex flex-col gap-2">
        <Checkbox
          label="Every project"
          checked={on.length === 0 ? false : on.length === names.length ? true : "indeterminate"}
          onChange={(all) => setOn(all ? names : [])}
        />
        <div className="flex flex-col gap-2 pl-6">
          {names.map((name) => (
            <Checkbox
              key={name}
              label={name}
              checked={on.includes(name)}
              onChange={(next) => setOn(next ? [...on, name] : on.filter((one) => one !== name))}
            />
          ))}
        </div>
      </div>
    )
  },
})

SelectAll.test("checks them all at once", async ({ canvas, userEvent }) => {
  const all = canvas.getByRole("checkbox", { name: "Every project" })
  await expect(all).toBePartiallyChecked()
  await userEvent.click(all)
  for (const box of canvas.getAllByRole("checkbox")) await expect(box).toBeChecked()
})
