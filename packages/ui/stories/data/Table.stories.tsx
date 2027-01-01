import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Badge, Table } from "../../src/index.ts"

const meta = preview.meta({
  title: "Data display/Table",
  component: Table,
  args: {
    label: "Checks",
    columns: [
      { key: "check", label: "Check" },
      { key: "before", label: "Before" },
      { key: "after", label: "After" },
      { key: "state", label: "State" },
    ],
    rows: [
      {
        check: "Unit tests",
        before: "412",
        after: "418",
        state: <Badge tone="success">Passed</Badge>,
      },
      { check: "Bundle size", before: "212 KB", after: "212 KB", state: <Badge>Same</Badge> },
      {
        check: "Coverage",
        before: "81 %",
        after: "79 %",
        state: <Badge tone="danger">Down</Badge>,
      },
    ],
  },
})

export const Default = meta.story({})

Default.test("is a table with named columns", async ({ canvas }) => {
  await expect(canvas.getByRole("table", { name: "Checks" })).toBeVisible()
  await expect(canvas.getAllByRole("columnheader")).toHaveLength(4)
})

/** Wider than its place: it scrolls, the page does not. */
export const Narrow = meta.story({
  decorators: [
    (Story) => (
      <div className="w-64">
        <Story />
      </div>
    ),
  ],
})
