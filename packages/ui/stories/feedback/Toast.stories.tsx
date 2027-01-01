import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, Toaster, toast } from "../../src/index.ts"

const undo = fn()

const meta = preview.meta({
  title: "Feedback/Toast",
  component: Toaster,
  parameters: { docs: { story: { inline: false, height: "320px" } } },
  decorators: [
    (Story) => (
      <div className="min-h-64">
        <Story />
      </div>
    ),
  ],
  beforeEach: () => {
    undo.mockClear()
  },
  render: (args) => (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => toast({ title: "Archived", action: { label: "Undo", onClick: undo } })}
        >
          With an action
        </Button>
        <Button onClick={() => toast({ tone: "success", title: "Merged into main" })}>
          Success
        </Button>
        <Button onClick={() => toast({ tone: "danger", title: "The push was refused", href: "#" })}>
          Failure
        </Button>
      </div>
      <Toaster {...args} />
    </>
  ),
})

/** Toasts stack, wait while one reads them, and leave by themselves. */
export const Default = meta.story({})

Default.test("does its action, then leaves", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "With an action" }))
  await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
  await expect(undo).toHaveBeenCalledOnce()
  await waitFor(() => expect(screen.queryByText("Archived")).toBeNull())
})

export const Stacked = meta.story({
  play: async () => {
    toast({ title: "Archived", action: { label: "Undo", onClick: undo } })
    toast({ tone: "danger", title: "The push was refused", href: "#" })
    toast({ tone: "success", title: "Merged into main" })
    await waitFor(() => expect(screen.getByText("Merged into main")).toBeVisible())
  },
})
