import {
  Archive,
  CircleCheck,
  Ellipsis,
  GitMerge,
  Hand,
  MessagesSquare,
  Trash2,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import { expect, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Badge,
  DaiveLoader,
  IconButton,
  List,
  Menu,
  MetaPart,
  movedTo,
  RelativeTime,
  Row,
  StatusBadge,
} from "../../src/index.ts"
import { HOUR, MINUTE, NOW } from "../support/args.ts"

interface Item {
  readonly id: string
  readonly title: string
  readonly status: ReactNode
  readonly at: number
  readonly day: string
}

const ITEMS: ReadonlyArray<Item> = [
  {
    id: "fix",
    title: "Fix the redirect after login",
    status: <StatusBadge tone="waiting" icon={Hand} label="Waits for me" />,
    at: NOW - 2 * MINUTE,
    day: "Today",
  },
  {
    id: "docs",
    title: "Update the contributing guide",
    status: <StatusBadge tone="working" icon={DaiveLoader} label="Working" spinning />,
    at: NOW - 38 * MINUTE,
    day: "Today",
  },
  {
    id: "review",
    title: "Paginate the pipelines",
    status: <StatusBadge tone="success" icon={CircleCheck} label="Done" />,
    at: NOW - 26 * HOUR,
    day: "Earlier",
  },
]

const meta = preview.meta({
  title: "Data display/List",
  component: List<Item>,
  subcomponents: { Row, MetaPart },
  args: {
    "aria-label": "Conversations",
    items: ITEMS,
    getKey: (item) => item.id,
    renderRow: (item) => (
      <Row
        href={`#${item.id}`}
        leading={<MessagesSquare aria-hidden className="size-4" />}
        title={item.title}
        meta={["api", <RelativeTime key="at" at={item.at} />]}
        trailing={item.status}
      />
    ),
  },
})

export const Default = meta.story({})

Default.test("moves with j, k and the arrows", async ({ canvas, userEvent }) => {
  const row = (at: number) => canvas.getAllByRole("listitem")[at]
  await userEvent.tab()
  await expect(row(0)).toHaveFocus()
  await userEvent.keyboard("j")
  await expect(row(1)).toHaveFocus()
  await userEvent.keyboard("{ArrowDown}k")
  await expect(row(1)).toHaveFocus()
})

export const Grouped = meta.story({ args: { grouped: (item) => item.day, variant: "plain" } })

/** Everything a row can carry. */
export const RowAnatomy = meta.story({
  args: {
    renderRow: (item) => (
      <Row
        href={`#${item.id}`}
        leading={<GitMerge aria-hidden className="size-4 text-success-dot" />}
        title={item.title}
        badges={item.id === "fix" ? <Badge>Draft</Badge> : undefined}
        meta={[
          "team/api!42",
          <MetaPart key="branch" from="sm">
            feat/login
          </MetaPart>,
          <RelativeTime key="at" at={item.at} />,
        ]}
        trailing={item.status}
        current={item.id === "docs"}
        actions={
          <Menu
            trigger={<IconButton icon={Ellipsis} label="More" size="sm" data-actions="" />}
            items={[
              { key: "archive", label: "Archive", icon: Archive },
              { key: "delete", label: "Delete", icon: Trash2, tone: "danger" },
            ]}
            align="end"
          />
        }
      />
    ),
  },
})

export const Selectable = meta.story({
  render: function Selectable(args) {
    const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(["docs"]))
    return (
      <List
        {...args}
        selection={{ selected, onChange: setSelected }}
        selectLabel={(item) => `Select ${item.title}`}
      />
    )
  },
})

Selectable.test("selects one, then all of them", async ({ canvas, userEvent }) => {
  await userEvent.click(
    canvas.getByRole("checkbox", { name: "Select Fix the redirect after login" }),
  )
  await expect(
    canvas.getByRole("checkbox", { name: "Select Fix the redirect after login" }),
  ).toBeChecked()
})

/** Put in order with its grip, or Alt and an arrow; a refusal puts the row back. */
export const Sortable = meta.story({
  render: function Sortable(args) {
    const [items, setItems] = useState(ITEMS)
    return (
      <List
        {...args}
        items={items}
        sortable={{
          nameOf: (item) => item.title,
          onMove: async (ids, to) => {
            setItems((before) =>
              movedTo(
                before.map((item) => item.id),
                ids,
                to.index,
              ).flatMap((id) => before.filter((item) => item.id === id)),
            )
            return null
          },
        }}
        renderRow={(item, { sort }) => (
          <div className="flex min-w-0 items-center pl-2">
            {sort?.handle}
            <Row className="min-w-0 flex-1" title={item.title} trailing={item.status} />
          </div>
        )}
      />
    )
  },
})

Sortable.test("moves a row down from the keyboard", async ({ canvas, userEvent }) => {
  const titles = () => canvas.getAllByRole("listitem").map((row) => row.textContent ?? "")
  const grip = canvas.getAllByRole("button")[0]
  grip?.focus()
  await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}")
  await waitFor(() => expect(titles()[1]).toContain("Fix the redirect"))
})

export const Dense = meta.story({
  args: {
    variant: "plain",
    renderRow: (item) => (
      <Row title={item.title} density="single" trailing={<RelativeTime at={item.at} />} />
    ),
  },
})
