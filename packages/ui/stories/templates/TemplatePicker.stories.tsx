import { useState } from "react"
import { expect, fn, screen, waitFor, within } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, TemplatePicker } from "../../src/index.ts"
import { SAMPLES, SampleFrame } from "./samples.tsx"

const picked = fn()

const meta = preview.meta({
  title: "Templates/TemplatePicker",
  component: TemplatePicker,
  tags: ["new"],
  args: {
    open: true,
    onOpenChange: () => {},
    title: "Add to the home page",
    templates: SAMPLES,
    renderPreview: (id: string) => (
      <div className="h-80">
        <SampleFrame id={id} />
      </div>
    ),
    onPick: picked,
  },
  parameters: { controls: { include: [] } },
  render: function Render(args) {
    const [open, setOpen] = useState(args.open)
    return (
      <>
        <Button onClick={() => setOpen(true)}>Add a template</Button>
        <TemplatePicker {...args} open={open} onOpenChange={setOpen} />
      </>
    )
  },
})

/** What brings them, on the left; how it will look, on the right. */
export const Default = meta.story({})
Default.test("finds one by what it shows, looks at it and adds it", async ({ userEvent }) => {
  const dialog = within(await screen.findByRole("dialog"))
  // The dialog fades in.
  await waitFor(() =>
    expect(dialog.getByRole("heading", { name: "List of issues", level: 3 })).toBeVisible(),
  )
  await userEvent.type(dialog.getByRole("searchbox"), "pull checks")
  await waitFor(() => expect(dialog.queryByRole("button", { name: /Quota/ })).toBeNull())
  await userEvent.click(dialog.getByRole("button", { name: /Live checks/ }))
  await userEvent.click(dialog.getByRole("button", { name: "Add" }))
  await expect(picked).toHaveBeenLastCalledWith("checks")
})
Default.test("says when there is none", async ({ userEvent }) => {
  const dialog = within(await screen.findByRole("dialog"))
  await userEvent.type(dialog.getByRole("searchbox"), "nothing like it")
  // The dialog fades in.
  await waitFor(() => expect(dialog.getByText("Nothing matches.")).toBeVisible())
  await expect(dialog.queryByRole("button", { name: "Add" })).toBeNull()
})
