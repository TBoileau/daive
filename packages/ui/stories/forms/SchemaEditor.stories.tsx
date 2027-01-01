import { useState } from "react"
import { expect, fn, screen } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { type SchemaByHand, SchemaEditor, type SchemaField } from "../../src/index.ts"

const FIELDS: ReadonlyArray<SchemaField> = [
  { name: "title", required: true, type: { kind: "text" } },
  { name: "severity", required: true, type: { kind: "choice", options: ["low", "high"] } },
  {
    name: "steps",
    required: false,
    type: {
      kind: "list",
      of: { kind: "object", fields: [{ name: "action", required: true, type: { kind: "text" } }] },
    },
  },
]

const byHand: SchemaByHand = {
  print: (fields) => JSON.stringify(fields, null, 2),
  read: (text) => {
    try {
      return { fields: JSON.parse(text) as ReadonlyArray<SchemaField> }
    } catch {
      return { problems: [{ line: 1, words: "This is not JSON." }] }
    }
  },
}

const meta = preview.meta({
  title: "Forms/SchemaEditor",
  component: SchemaEditor,
  tags: ["new"],
  args: {
    "aria-label": "Inputs",
    fields: FIELDS,
    onChange: fn(),
    onUnread: fn(),
    schemas: [{ value: "person", label: "Person" }],
    byHand,
  },
  render: function Render(args) {
    const [fields, setFields] = useState(args.fields)
    return (
      <div className="max-w-3xl">
        <SchemaEditor
          {...args}
          fields={fields}
          onChange={(next) => {
            setFields(next)
            args.onChange(next)
          }}
        />
      </div>
    )
  },
})

export const Default = meta.story({})

Default.test("adds a choice", async ({ canvas, args, userEvent }) => {
  const adds = canvas.getAllByRole("button", { name: "Add a field" })
  await userEvent.click(adds.at(-1) as HTMLElement)
  await userEvent.click(canvas.getByRole("combobox", { name: "Type of field" }))
  await userEvent.click(await screen.findByRole("option", { name: "Choice" }))
  await userEvent.type(await canvas.findByRole("textbox", { name: "Choices of field" }), "yes,")
  await expect(args.onChange).toHaveBeenLastCalledWith([
    ...FIELDS,
    { name: "field", required: false, type: { kind: "choice", options: ["yes"] } },
  ])
})

Default.test("is written as JSON too", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("radio", { name: "JSON" }))
  const text = canvas.getByRole("textbox", { name: "Inputs" })
  await userEvent.clear(text)
  await expect(canvas.getByRole("radio", { name: "Fields" })).toBeDisabled()
  await expect(args.onUnread).toHaveBeenLastCalledWith(true)
  await userEvent.click(text)
  await userEvent.paste("[]")
  await expect(args.onChange).toHaveBeenLastCalledWith([])
  await userEvent.click(canvas.getByRole("radio", { name: "Fields" }))
  await expect(canvas.getByText("No field yet.")).toBeVisible()
})

export const Empty = meta.story({ args: { fields: [], byHand: undefined } })
/** A name that is missing, wrong or taken is said where it is. */
export const WithProblems = meta.story({
  args: {
    fields: ["", "due date", "title", "title"].map((name) => ({
      name,
      required: false,
      type: { kind: "text" as const },
    })),
  },
})
export const Narrow = meta.story({ globals: { viewport: { value: "phone", isRotated: false } } })

/** Read only, as JSON too. */
export const Disabled = meta.story({ args: { disabled: true } })

Disabled.test("does not change", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("radio", { name: "JSON" }))
  await userEvent.type(canvas.getByRole("textbox", { name: "Inputs" }), "x")
  await expect(args.onChange).not.toHaveBeenCalled()
})
