import { Trash2 } from "lucide-react"
import { useState } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, ConfirmDialog, Dialog, Field, Input, Textarea } from "../../src/index.ts"

const confirmed = fn()

const meta = preview.meta({
  title: "Overlays/Dialog",
  component: Dialog,
  subcomponents: { ConfirmDialog },
  parameters: { docs: { story: { inline: false, height: "420px" } } },
  args: { open: true, onOpenChange: fn(), title: "Rename the project" },
  beforeEach: () => {
    confirmed.mockReset()
  },
  render: function Render(args) {
    const [open, setOpen] = useState(args.open)
    const change = (next: boolean) => {
      setOpen(next)
      args.onOpenChange(next)
    }
    return (
      <>
        <Button onClick={() => change(true)}>Open</Button>
        <Dialog
          {...args}
          open={open}
          onOpenChange={change}
          footer={
            <>
              <Button onClick={() => change(false)}>Cancel</Button>
              <Button variant="primary" onClick={() => change(false)}>
                Rename
              </Button>
            </>
          }
        >
          <Field label="Name">
            {(ids) => <Input id={ids.id} aria-describedby={ids.describedBy} defaultValue="api" />}
          </Field>
        </Dialog>
      </>
    )
  },
})

export const Default = meta.story({
  args: { description: "Its folder on the disk keeps its name." },
})

Default.test("closes with Escape and gives the focus back", async ({ args, userEvent }) => {
  await waitFor(() =>
    expect(screen.getByRole("dialog", { name: "Rename the project" })).toBeVisible(),
  )
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  await expect(args.onOpenChange).toHaveBeenCalledWith(false)
})

/** Something was typed: leaving asks first. */
export const Unsaved = meta.story({ args: { dirty: true } })

Unsaved.test("asks before it loses what was typed", async ({ userEvent }) => {
  await screen.findByRole("dialog")
  await userEvent.keyboard("{Escape}")
  await expect(await screen.findByText("Close without saving?")).toBeInTheDocument()
  await expect(screen.getByRole("dialog")).toBeInTheDocument()
})

export const Sizes = meta.story({
  args: { open: false },
  render: function Sizes() {
    const [size, setSize] = useState<"sm" | "md" | "lg" | "wide" | "xl" | null>(null)
    return (
      <div className="flex gap-2">
        {(["sm", "md", "lg", "wide", "xl"] as const).map((one) => (
          <Button key={one} onClick={() => setSize(one)}>
            {one}
          </Button>
        ))}
        <Dialog
          open={size !== null}
          onOpenChange={(open) => (open ? undefined : setSize(null))}
          size={size ?? "md"}
          title={`A dialog, ${size ?? "md"}`}
        >
          <Textarea aria-label="Notes" rows={6} placeholder="Notes" />
        </Dialog>
      </div>
    )
  },
})

/** A yes or no, which waits for its own work. */
export const Confirm = meta.story({
  render: function Confirm() {
    const [open, setOpen] = useState(true)
    return (
      <>
        <Button variant="danger" icon={Trash2} onClick={() => setOpen(true)}>
          Delete
        </Button>
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title="Delete this project?"
          body="Its history goes with it. Nothing on the disk is touched."
          confirmLabel="Delete"
          tone="danger"
          onConfirm={async () => {
            await new Promise((resolve) => setTimeout(resolve, 100))
            confirmed()
          }}
        />
      </>
    )
  },
})

Confirm.test("does it, then closes", async ({ userEvent }) => {
  const dialog = await screen.findByRole("dialog")
  await expect(dialog).toHaveAccessibleName("Delete this project?")
  await userEvent.click(screen.getByRole("button", { name: "Delete" }))
  await waitFor(() => expect(confirmed).toHaveBeenCalledOnce())
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
})

export const ConfirmFails = meta.story({
  render: () => (
    <ConfirmDialog
      open
      onOpenChange={() => {}}
      title="Delete this project?"
      confirmLabel="Delete"
      tone="danger"
      onConfirm={async () => {
        throw new Error("locked")
      }}
      describeError={() => "Someone works in it: it cannot be deleted now."}
    />
  ),
  play: async ({ userEvent }) => {
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }))
    await expect(await screen.findByText(/Someone works in it/)).toBeInTheDocument()
  },
})
