import { useState } from "react"
import { expect, fn, screen, within } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, TemplateInputs } from "../../src/index.ts"

const meta = preview.meta({
  title: "Templates/TemplateInputs",
  component: TemplateInputs,
  tags: ["new"],
  args: {
    open: true,
    onOpenChange: () => {},
    title: "Quick note",
    description: "What it shows on the home page.",
    fields: [
      { kind: "text", name: "title", label: "Title", required: true },
      { kind: "number", name: "most", label: "How many", required: false },
      { kind: "toggle", name: "done", label: "Show what is done", required: true },
    ],
    values: { most: 5 },
    submitLabel: "Add",
    onSubmit: fn(),
  },
  parameters: { controls: { include: ["busy"] } },
  render: function Render(args) {
    const [open, setOpen] = useState(args.open)
    return (
      <>
        <Button onClick={() => setOpen(true)}>Add</Button>
        <TemplateInputs {...args} open={open} onOpenChange={setOpen} />
      </>
    )
  },
})

/** What the place gives is there already; what is missing is said. */
export const Default = meta.story({})
Default.test("is sent once nothing is missing", async ({ args, userEvent }) => {
  const dialog = within(await screen.findByRole("dialog"))
  const add = dialog.getByRole("button", { name: "Add" })
  await expect(add).toHaveAttribute("aria-disabled", "true")
  await userEvent.type(dialog.getByRole("textbox", { name: /Title/ }), "To do first")
  await userEvent.click(add)
  await expect(args.onSubmit).toHaveBeenCalledWith({
    ...{ title: "To do first", most: 5, done: false },
  })
})
