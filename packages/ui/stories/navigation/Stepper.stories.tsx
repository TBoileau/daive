import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Stepper } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Navigation/Stepper",
  component: Stepper,
  tags: ["new"],
  args: {
    "aria-label": "Setup",
    current: 1,
    onSelect: fn(),
    steps: [
      { id: "folder", title: "Folder", description: "Where the code is" },
      { id: "account", title: "Account", description: "Who it speaks as" },
      { id: "done", title: "Ready", description: "A last look" },
    ],
  },
  render: (args) => (
    <Hold initial={args.current}>
      {(current, set) => (
        <Stepper
          {...args}
          current={current}
          onSelect={(index) => {
            set(index)
            args.onSelect?.(index)
          }}
        />
      )}
    </Hold>
  ),
})

export const Horizontal = meta.story({})

Horizontal.test("goes back to a step done", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /Folder/ }))
  await expect(args.onSelect).toHaveBeenCalledWith(0)
})

export const Vertical = meta.story({ args: { orientation: "vertical" } })
export const WithError = meta.story({
  args: {
    current: 2,
    steps: [
      { id: "folder", title: "Folder" },
      { id: "account", title: "Account", error: true },
      { id: "done", title: "Ready" },
    ],
  },
})
export const Finished = meta.story({ args: { current: 3 } })
