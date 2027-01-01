import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { TagsInput } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/TagsInput",
  component: TagsInput,
  tags: ["new"],
  args: {
    "aria-label": "Labels",
    value: ["frontend", "security"] as ReadonlyArray<string>,
    onChange: fn(),
    placeholder: "Add a label",
  },
  render: (args) => (
    <div className="max-w-md">
      <Hold initial={args.value}>
        {(value, set) => (
          <TagsInput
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

Default.test(
  "adds with Enter or a comma, removes with Backspace",
  async ({ canvas, args, userEvent }) => {
    const field = canvas.getByRole("textbox", { name: "Labels" })
    await userEvent.type(field, "bug{Enter}docs,")
    await expect(args.onChange).toHaveBeenLastCalledWith(["frontend", "security", "bug", "docs"])
    await userEvent.keyboard("{Backspace}")
    await expect(args.onChange).toHaveBeenLastCalledWith(["frontend", "security", "bug"])
  },
)

export const Empty = meta.story({ args: { value: [] } })
/** Only words without a space are taken. */
export const Refuses = meta.story({ args: { value: [], accepts: (tag) => !tag.includes(" ") } })
export const Invalid = meta.story({ args: { invalid: true } })
export const Disabled = meta.story({ args: { disabled: true } })

Empty.test("takes a pasted list, a line each", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("textbox"))
  await userEvent.paste("one\ntwo\nthree")
  await expect(args.onChange).toHaveBeenLastCalledWith(["one", "two", "three"])
})

Refuses.test("lets what was refused be corrected", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox")
  await userEvent.click(field)
  await userEvent.paste("a b, c d")
  await expect(field).toHaveValue("a b, c d")
  await userEvent.type(field, "x", { initialSelectionStart: 1, initialSelectionEnd: 2 })
  await expect(args.onChange).not.toHaveBeenCalled()
  await expect(field).toHaveValue("axb, c d")
})
