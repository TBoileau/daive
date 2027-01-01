import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Pagination } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Navigation/Pagination",
  component: Pagination,
  tags: ["new"],
  args: { page: 4, pageCount: 12, onChange: fn() },
  render: (args) => (
    <Hold initial={args.page}>
      {(page, set) => (
        <Pagination
          {...args}
          page={page}
          onChange={(next) => {
            set(next)
            args.onChange(next)
          }}
        />
      )}
    </Hold>
  ),
})

export const Default = meta.story({ args: { pageSize: 25, total: 291 } })

Default.test("goes to the next page", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /next/i }))
  await expect(args.onChange).toHaveBeenCalledWith(5)
  await expect(canvas.getByRole("button", { current: "page" })).toHaveTextContent("5")
})

export const Few = meta.story({ args: { page: 1, pageCount: 3 } })
export const Last = meta.story({ args: { page: 12 } })

Default.test("keeps the focus at the last page", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /^Page 12|^12$/ }))
  await userEvent.click(canvas.getByRole("button", { name: /previous/i }))
  const next = canvas.getByRole("button", { name: /next/i })
  await userEvent.click(next)
  await expect(next).toHaveAttribute("aria-disabled", "true")
  await expect(next).toHaveFocus()
})

/** A filter left fewer pages than the one asked for: it shows the last. */
export const PastTheEnd = meta.story({ args: { page: 5, pageCount: 3, pageSize: 20, total: 60 } })

PastTheEnd.test("stays inside", async ({ canvas }) => {
  await expect(canvas.getByRole("status")).toHaveTextContent("41 to 60 of 60")
})
