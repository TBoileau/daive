import { Link } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { OpenField } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Inputs/OpenField",
  component: OpenField,
  args: {
    label: "Reference or link",
    placeholder: "team/api!42",
    icon: Link,
    submitLabel: "Open",
    onSubmit: fn((text: string) => (text.includes("!") ? null : "I cannot read this reference.")),
  },
  argTypes: { icon: iconArg },
  decorators: [
    (Story) => (
      <div className="max-w-md pb-12">
        <Story />
      </div>
    ),
  ],
})

export const Empty = meta.story({})

Empty.test("opens what it can read, and empties", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox", { name: "Reference or link" })
  await userEvent.type(field, "team/api!42{Enter}")
  await expect(args.onSubmit).toHaveBeenCalledWith("team/api!42")
  await expect(field).toHaveValue("")
})

export const Refused = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("textbox"), "nothing like it{Enter}")
    await expect(canvas.getByText("I cannot read this reference.")).toBeVisible()
    await expect(canvas.getByRole("textbox")).toHaveValue("nothing like it")
  },
})
