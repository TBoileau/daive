import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { SearchField } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/SearchField",
  component: SearchField,
  args: { value: "", onChange: fn(), placeholder: "Name, branch, label" },
  argTypes: { ref: { table: { disable: true } } },
  render: (args) => (
    <div className="max-w-sm">
      <Hold initial={args.value}>
        {(value, set) => (
          <SearchField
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

export const Empty = meta.story({})

Empty.test("clears, then leaves, with Escape", async ({ canvas, userEvent }) => {
  const field = canvas.getByRole("searchbox")
  await userEvent.type(field, "redirect")
  await expect(field).toHaveValue("redirect")
  await userEvent.keyboard("{Escape}")
  await expect(field).toHaveValue("")
  await expect(field).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await expect(field).not.toHaveFocus()
})

export const WithCount = meta.story({ args: { value: "redirect", count: "3 of 12" } })

/** The page's own search: `/` reaches it from anywhere. */
export const PageSearch = meta.story({ args: { pageSearch: true } })

PageSearch.test("takes the focus with /", async ({ canvas, userEvent }) => {
  await userEvent.keyboard("/")
  await expect(canvas.getByRole("searchbox")).toHaveFocus()
  await expect(canvas.getByRole("searchbox")).toHaveValue("")
})
