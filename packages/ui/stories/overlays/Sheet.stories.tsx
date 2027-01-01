import { useState } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, DataList, Sheet } from "../../src/index.ts"

const meta = preview.meta({
  title: "Overlays/Sheet",
  component: Sheet,
  tags: ["new"],
  parameters: { layout: "fullscreen", docs: { story: { inline: false, height: "480px" } } },
  args: {
    open: true,
    onOpenChange: fn(),
    title: "Pipeline #8812",
    description: "feat/login-redirect · 4 min ago",
    children: (
      <DataList
        divided
        items={[
          { key: "State", value: "Failed", tone: "danger" },
          { key: "Duration", value: "14 min" },
          { key: "Commit", value: "a9d4c02", mono: true },
        ]}
      />
    ),
  },
  render: function Render(args) {
    const [open, setOpen] = useState(args.open)
    const change = (next: boolean) => {
      setOpen(next)
      args.onOpenChange(next)
    }
    return (
      <div className="h-[480px] p-6">
        <Button onClick={() => change(true)}>Open</Button>
        <Sheet {...args} open={open} onOpenChange={change} />
      </div>
    )
  },
})

/** Details beside the page: it slides in from an edge. */
export const Right = meta.story({
  args: {
    footer: (
      <>
        <Button>Logs</Button>
        <Button variant="primary">Run again</Button>
      </>
    ),
  },
})

Right.test("closes with Escape", async ({ args, userEvent }) => {
  await waitFor(() => expect(screen.getByRole("dialog", { name: "Pipeline #8812" })).toBeVisible())
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  await expect(args.onOpenChange).toHaveBeenCalledWith(false)
})

export const Left = meta.story({ args: { side: "left" } })
/** On a phone. */
export const Bottom = meta.story({
  args: { side: "bottom" },
  globals: { viewport: { value: "phone", isRotated: false } },
})

Right.test("gives the focus back to what opened it", async ({ canvas, userEvent }) => {
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  const opener = await canvas.findByRole("button", { name: "Open" })
  await userEvent.click(opener)
  await screen.findByRole("dialog")
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(opener).toHaveFocus())
})
