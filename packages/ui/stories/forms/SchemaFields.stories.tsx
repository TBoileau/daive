import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Combobox,
  type FieldDescriptor,
  RelationControl,
  type RelationControlProps,
  SchemaFields,
} from "../../src/index.ts"
import { DAY, NOW } from "../support/args.ts"
import { browseSample } from "../support/samples.ts"

const FIELDS: ReadonlyArray<FieldDescriptor> = [
  { kind: "text", name: "name", label: "Name", required: true, placeholder: "review" },
  { kind: "list", name: "labels", label: "Labels", item: "text", required: false },
  {
    kind: "pick",
    name: "mode",
    label: "Mode",
    required: true,
    many: false,
    options: [
      { value: "review", label: "Only review" },
      { value: "fix", label: "Review and fix" },
    ],
  },
  {
    kind: "toggle",
    name: "notify",
    label: "Notify when it ends",
    help: "On this computer.",
    required: false,
  },
  {
    kind: "object",
    name: "person",
    label: "Person",
    required: true,
    fields: [
      { kind: "text", name: "name", label: "First name", required: true },
      { kind: "text", name: "age", label: "Age", required: false },
    ],
  },
  {
    kind: "array",
    name: "steps",
    label: "Steps",
    required: false,
    item: { kind: "text", name: "step", label: "Step", required: true },
  },
  { kind: "relation", name: "owner", label: "Owner", of: "person", many: false, required: false },
  { kind: "path", name: "folder", label: "Folder", directory: true, required: false },
  { kind: "json", name: "extra", label: "Extra", help: "Any JSON.", required: false },
  { kind: "secret", name: "token", label: "Token", required: true },
  {
    kind: "number",
    name: "timeout",
    label: "Time limit",
    unit: "s",
    min: 5,
    max: 600,
    required: false,
    group: "General",
    advanced: true,
  },
]

/** The app gives the control of what is kept elsewhere. */
const PickPerson = ({ value, onChange, ...field }: RelationControlProps) => (
  <Combobox
    id={field.id}
    aria-label="Owner"
    aria-describedby={field["aria-describedby"]}
    value={typeof value === "string" ? value : null}
    onChange={onChange}
    options={[
      { value: "ana", label: "Ana Lopez" },
      { value: "bob", label: "Bob Martin" },
    ]}
  />
)

const meta = preview.meta({
  title: "Forms/SchemaFields",
  component: SchemaFields,
  subcomponents: { RelationControl: RelationControl.Provider as never },
  args: {
    fields: FIELDS,
    values: {
      name: "review",
      labels: ["bug"],
      timeout: 30,
      notify: true,
      mode: "review",
      person: { name: "Ada", age: "36" },
      steps: ["Read", "Fix"],
      extra: { depth: 2 },
      owner: "ana",
      folder: "~/code/api",
    },
    onChange: fn(),
    browse: browseSample({ git: "Git repository", added: "Already added" }),
    secrets: {
      status: () => ({ set: true, hint: "9c1e", updatedAt: NOW - DAY }),
      save: async () => {},
      clear: async () => {},
    },
  },
  render: function Render(args) {
    const [values, setValues] = useState(args.values)
    return (
      <RelationControl.Provider value={PickPerson}>
        <div className="max-w-xl">
          <SchemaFields
            {...args}
            values={values}
            onChange={(name, value) => {
              setValues((before) => ({ ...before, [name]: value }))
              args.onChange(name, value)
            }}
          />
        </div>
      </RelationControl.Provider>
    )
  },
})

/** A form drawn from a description: a plugin says its fields, the kit draws them. */
export const EveryKind = meta.story({})

EveryKind.test("says what changed, by name", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: /Notify when it ends/ }))
  await expect(args.onChange).toHaveBeenCalledWith("notify", false)
  await userEvent.click(canvas.getByRole("radio", { name: /Review and fix/ }))
  await expect(args.onChange).toHaveBeenLastCalledWith("mode", "fix")
})

export const WithIssues = meta.story({
  args: { issues: { name: "Another one has this name.", "person.age": "It is not a number." } },
})
export const Cards = meta.story({ args: { variant: "card" } })
