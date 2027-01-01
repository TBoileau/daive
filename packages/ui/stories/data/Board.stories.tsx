import { Plus } from "lucide-react"
import { useState } from "react"
import { expect, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Board, Chip, IconButton, moveCard, PriorityIcon } from "../../src/index.ts"

interface Task {
  readonly id: string
  readonly title: string
  readonly priority: number
  readonly label: string
}

const TASKS: ReadonlyArray<Task> = [
  { id: "a", title: "Keep the query after login", priority: 1, label: "api" },
  { id: "b", title: "Paginate the pipelines", priority: 3, label: "web" },
  { id: "c", title: "Write the migration guide", priority: 4, label: "docs" },
  { id: "d", title: "Retry a webhook that failed", priority: 2, label: "api" },
]

const meta = preview.meta({
  title: "Data display/Board",
  component: Board<Task>,
  tags: ["new"],
  args: {
    "aria-label": "Tasks",
    columns: [],
    getKey: (task) => task.id,
    nameOf: (task) => task.title,
    onMove: () => {},
    renderCard: (task) => (
      <div className="flex flex-col gap-2">
        <span className="text-body text-primary">{task.title}</span>
        <span className="flex items-center gap-2">
          <PriorityIcon priority={task.priority} label="Priority" />
          <Chip>{task.label}</Chip>
        </span>
      </div>
    ),
  },
  render: function Render(args) {
    const [order, setOrder] = useState<Readonly<Record<string, ReadonlyArray<string>>>>({
      todo: ["a", "b"],
      doing: ["d"],
      done: [],
    })
    const tasks = (column: string) =>
      (order[column] ?? []).flatMap((id) => TASKS.filter((task) => task.id === id))
    return (
      <Board
        {...args}
        columns={[
          {
            id: "todo",
            title: "To do",
            items: tasks("todo"),
            action: <IconButton icon={Plus} label="Add a task" size="sm" />,
          },
          { id: "doing", title: "In progress", tone: "working", items: tasks("doing") },
          { id: "done", title: "Done", tone: "success", items: tasks("done") },
        ]}
        onMove={(id, to) => setOrder((before) => moveCard(before, id, to))}
      />
    )
  },
})

/** Cards drag between columns; the grip does the same from the keyboard. */
export const Default = meta.story({})

Default.test("moves a card to the next column from the keyboard", async ({ canvas, userEvent }) => {
  const grip = canvas.getByRole("button", { name: /Keep the query after login/ })
  grip.focus()
  await userEvent.keyboard(" {ArrowRight} ")
  const doing = canvas.getByRole("region", { name: /In progress/ })
  await expect(doing).toHaveTextContent("Keep the query after login")
})

Default.test("is lifted by a click without a pointer", async ({ canvas }) => {
  const grip = canvas.getByRole("button", { name: /Keep the query after login/ })
  grip.click()
  await waitFor(() => expect(grip).toHaveAttribute("aria-pressed", "true"))
})
