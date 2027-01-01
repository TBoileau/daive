import { useState } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  type Condition,
  ConditionEditor,
  type ConditionField,
  ViewBar,
  type ViewBarProps,
} from "../../src/index.ts"

const FIELDS: ReadonlyArray<ConditionField> = [
  { name: "title", label: "Title", type: "text" },
  {
    name: "state",
    label: "State",
    type: "choice",
    options: [
      { value: "open", label: "Open" },
      { value: "draft", label: "Draft" },
      { value: "merged", label: "Merged" },
    ],
  },
  {
    name: "reviewer",
    label: "Reviewer",
    type: "choice",
    options: [
      { value: "@me", label: "Me" },
      { value: "ana", label: "Ana Lopez" },
    ],
  },
  { name: "updated", label: "Updated", type: "date" },
  { name: "size", label: "Lines", type: "number" },
  { name: "urgent", label: "Urgent", type: "boolean" },
]

const TO_REVIEW: ReadonlyArray<Condition> = [
  { field: "reviewer", operator: "is", values: ["@me"] },
  { field: "state", operator: "is", values: ["open"] },
]

const meta = preview.meta({
  title: "Navigation/ViewBar",
  component: ViewBar,
  tags: ["new"],
  args: {
    views: [
      { id: "all", name: "All", count: 42 },
      { id: "review", name: "To review", count: 4, own: true },
    ],
    view: "review",
    onView: fn(),
    fields: FIELDS,
    conditions: TO_REVIEW,
    onConditions: fn(),
    changed: false,
    onReset: fn(),
    onSave: fn(),
    onSaveAs: fn(async () => true),
    onRename: fn(async () => true),
    onRemove: fn(),
  },
  render: function Render(args: ViewBarProps) {
    const [conditions, setConditions] = useState(args.conditions)
    const [view, setView] = useState(args.view)
    return (
      <ViewBar
        {...args}
        view={view}
        onView={setView}
        conditions={conditions}
        changed={args.changed || conditions !== args.conditions}
        onReset={() => setConditions(args.conditions)}
        onConditions={(next) => {
          setConditions(next)
          args.onConditions(next)
        }}
      />
    )
  },
})

export const Default = meta.story({})

Default.test("adds a filter, and keeps it as a view", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "2 filters" }))
  await userEvent.click(await screen.findByRole("button", { name: "Add a filter" }))
  await userEvent.type(screen.getByRole("textbox", { name: "Value of Title" }), "login")
  await expect(args.onConditions).toHaveBeenLastCalledWith([
    ...TO_REVIEW,
    { field: "title", operator: "contains", values: ["login"] },
  ])
  await userEvent.keyboard("{Escape}")
  await userEvent.click(await canvas.findByRole("button", { name: "Save as a view" }))
  await userEvent.keyboard("Login{Enter}")
  await expect(args.onSaveAs).toHaveBeenCalledWith("Login")
})

Default.test("renames a view of one's own", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Options of To review" }))
  await userEvent.click(await screen.findByRole("menuitem", { name: "Rename" }))
  const field = await canvas.findByRole("textbox", { name: "Name of the view" })
  await waitFor(() => expect(field).toHaveFocus())
  await userEvent.clear(field)
  await userEvent.type(field, "Mine{Enter}")
  await expect(args.onRename).toHaveBeenCalledWith("review", "Mine")
})

/** The filters are no longer those of the view. */
export const Changed = meta.story({ args: { changed: true } })

/** The filters alone: what an automation or a rule asks. */
export const Conditions = meta.story({
  render: function Render() {
    const [conditions, setConditions] = useState<ReadonlyArray<Condition>>([
      ...TO_REVIEW,
      { field: "updated", operator: "within", values: ["7"] },
      { field: "urgent", operator: "is", values: ["true"] },
      { field: "gone", operator: "is", values: ["x"] },
    ])
    return (
      <div className="max-w-2xl">
        <ConditionEditor
          aria-label="Filters"
          fields={FIELDS}
          conditions={conditions}
          onChange={setConditions}
          empty="Every pull request."
        />
      </div>
    )
  },
})

Conditions.test("removes them one by one", async ({ canvas, userEvent }) => {
  for (const name of ["Reviewer", "State", "Updated", "Urgent", "gone"]) {
    await userEvent.click(canvas.getByRole("button", { name: `Remove ${name}` }))
  }
  await expect(canvas.getByText("Every pull request.")).toBeVisible()
})

Default.test("renames the view it began on", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Options of To review" }))
  await userEvent.click(await screen.findByRole("menuitem", { name: "Rename" }))
  await canvas.findByRole("textbox", { name: "Name of the view" })
  await userEvent.click(canvas.getByRole("tab", { name: /All/ }))
  await userEvent.click(canvas.getByRole("button", { name: "Save" }))
  await expect(args.onRename).toHaveBeenCalledWith("review", "To review")
})

/** Refused, a name is not lost. */
export const NotSaved = meta.story({ args: { onRename: fn(async () => false) } })

NotSaved.test("keeps the name typed", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Options of To review" }))
  await userEvent.click(await screen.findByRole("menuitem", { name: "Rename" }))
  const field = await canvas.findByRole("textbox", { name: "Name of the view" })
  await userEvent.type(field, " now{Enter}")
  await waitFor(() => expect(args.onRename).toHaveBeenCalledOnce())
  await expect(field).toHaveValue("To review now")
})
