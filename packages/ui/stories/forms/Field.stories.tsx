import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Field, type FieldIds, Input, Switch } from "../../src/index.ts"

const control = (ids: FieldIds) => (
  <Input id={ids.id} aria-describedby={ids.describedBy} invalid={ids.invalid} defaultValue="api" />
)

const meta = preview.meta({
  title: "Forms/Field",
  component: Field,
  args: { label: "Name", help: "Shown in the lists.", children: control },
  parameters: { controls: { exclude: ["children"] } },
  decorators: [
    (Story) => (
      <div className="max-w-lg">
        <Story />
      </div>
    ),
  ],
})

/** A label, its control, what helps, and what is wrong: tied together for everyone. */
export const Default = meta.story({})

Default.test("names and describes its control", async ({ canvas }) => {
  await expect(canvas.getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription(
    "Shown in the lists.",
  )
})

export const Required = meta.story({ args: { required: true } })
export const WithError = meta.story({ args: { error: "Another project has this name." } })

WithError.test("is invalid, and says why", async ({ canvas }) => {
  const field = canvas.getByRole("textbox")
  await expect(field).toBeInvalid()
  await expect(field).toHaveAccessibleDescription(/Another project has this name/)
})

export const WithWarning = meta.story({ args: { warning: "It starts with a capital elsewhere." } })
export const WithSource = meta.story({
  args: { source: <span className="text-caption text-tertiary">from team/api</span> },
})
export const Inline = meta.story({
  args: {
    label: "Notifications",
    help: "When something waits for an answer.",
    layout: "inline",
    children: (ids) => (
      <Switch id={ids.id} checked onChange={() => {}} label="Notifications" labelHidden />
    ),
  },
})
