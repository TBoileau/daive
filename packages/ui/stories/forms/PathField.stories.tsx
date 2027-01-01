import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { PathField } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"
import { browseSample } from "../support/samples.ts"

const meta = preview.meta({
  title: "Forms/PathField",
  component: PathField,
  args: {
    "aria-label": "Folder",
    value: "~/code/",
    onChange: fn(),
    browse: browseSample({ git: "Git repository", added: "Already added" }),
    validate: async (path: string) =>
      path.startsWith("~/nowhere")
        ? { tone: "danger" as const, message: "This folder does not exist." }
        : null,
  },
  render: (args) => (
    <div className="min-h-80 max-w-lg">
      <Hold initial={args.value}>
        {(value, set) => (
          <PathField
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

/** A folder of the disk, typed or browsed; who reads the disk is given. */
export const Default = meta.story({})
export const Browsing = meta.story({ args: { defaultOpen: true } })

Browsing.test("lists what the folder holds", async ({ canvas }) => {
  await expect(await canvas.findByText("Already added")).toBeVisible()
})

export const Refused = meta.story({ args: { value: "~/nowhere" } })
export const Disabled = meta.story({ args: { disabled: true } })
