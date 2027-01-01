import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { ScrollArea, SplitPane } from "../../src/index.ts"

const meta = preview.meta({
  title: "Layout/SplitPane",
  component: SplitPane,
  subcomponents: { ScrollArea },
  args: {
    id: "story",
    className: "h-64 rounded-lg border border-default bg-raised",
    panes: [
      {
        id: "list",
        label: "List",
        min: 160,
        max: 360,
        default: 240,
        children: <p className="p-4 text-body text-secondary">Between 160 and 360 px.</p>,
      },
      {
        id: "detail",
        label: "Detail",
        min: 200,
        default: "fill",
        children: <p className="p-4 text-body text-secondary">Takes what is left.</p>,
      },
    ],
  },
})

export const Horizontal = meta.story({})

Horizontal.test("is resized from the keyboard", async ({ canvas, userEvent }) => {
  const handle = canvas.getByRole("separator")
  const before = Number(handle.getAttribute("aria-valuenow"))
  handle.focus()
  await userEvent.keyboard("{ArrowRight}")
  await expect(Number(handle.getAttribute("aria-valuenow"))).toBeGreaterThan(before)
})

export const Vertical = meta.story({ args: { orientation: "vertical", id: "story-vertical" } })

/** Its edges fade where there is more to read. */
export const Scrolled = meta.story({
  render: () => (
    <ScrollArea
      fades
      aria-label="Changes"
      className="h-48 max-w-sm rounded-lg border border-default bg-raised"
    >
      <ul className="p-2">
        {Array.from({ length: 24 }, (_, index) => (
          <li key={index} className="flex h-8 items-center px-2 text-body">
            {`Change number ${index + 1}`}
          </li>
        ))}
      </ul>
    </ScrollArea>
  ),
})
