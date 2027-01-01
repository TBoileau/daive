import { expect, screen } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, Tooltip } from "../../src/index.ts"

const meta = preview.meta({
  title: "Overlays/Tooltip",
  component: Tooltip,
  args: { content: "Opens the palette", children: <Button variant="ghost">Search</Button> },
  decorators: [
    (Story) => (
      <div className="flex min-h-32 items-center justify-center">
        <Story />
      </div>
    ),
  ],
})

export const Default = meta.story({})

Default.test("describes its trigger on focus", async ({ canvas, userEvent }) => {
  await userEvent.tab()
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("Opens the palette")
  await expect(canvas.getByRole("button")).toHaveAccessibleDescription("Opens the palette")
})

export const Opened = meta.story({ args: { open: true, shortcut: "Mod+K" } })
export const Sides = meta.story({
  render: () => (
    <div className="grid grid-cols-2 gap-x-40 gap-y-16">
      {(["top", "right", "bottom", "left"] as const).map((side) => (
        <Tooltip key={side} content={`On the ${side}`} side={side} open>
          <Button>{side}</Button>
        </Tooltip>
      ))}
    </div>
  ),
})
