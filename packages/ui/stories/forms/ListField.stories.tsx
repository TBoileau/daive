import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { ListField } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Forms/ListField",
  component: ListField,
  args: {
    "aria-label": "Branches",
    value: ["main", "develop"] as ReadonlyArray<string>,
    onChange: fn(),
    placeholder: "Add a branch",
    mono: true,
    validate: (item: string) => (item.includes(" ") ? "A branch has no space." : null),
  },
  render: (args) => (
    <div className="max-w-lg">
      <Hold initial={args.value}>
        {(value, set) => (
          <ListField
            {...args}
            value={value}
            onChange={(next) => {
              set(next)
              args.onChange(next)
            }}
          />
        )}
      </Hold>
    </div>
  ),
})

export const Default = meta.story({})

Default.test("adds one, refuses a wrong one", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox")
  await userEvent.type(field, "release{Enter}")
  await expect(args.onChange).toHaveBeenLastCalledWith(["main", "develop", "release"])
  await userEvent.type(field, "two words{Enter}")
  await expect(canvas.getByText("A branch has no space.")).toBeVisible()
  await expect(args.onChange).toHaveBeenCalledOnce()
})

export const Empty = meta.story({ args: { value: [] } })
export const Disabled = meta.story({ args: { disabled: true } })
