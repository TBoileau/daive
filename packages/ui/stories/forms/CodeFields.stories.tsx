import { Play, Workflow } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  CodeEditor,
  CodeField,
  EditorBar,
  JsonField,
  PromptBlock,
  ReferenceField,
} from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Forms/Code fields",
  component: CodeField,
  subcomponents: { JsonField, CodeEditor, EditorBar, PromptBlock, ReferenceField },
  args: {
    "aria-label": "script.sh",
    language: "sh",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the shell reads it.
    value: 'set -euo pipefail\n\n# What is asked\necho "${INPUT_SCOPE}"\n',
    onChange: fn(),
    minLines: 6,
  },
  render: (args) => (
    <div className="max-w-2xl">
      <Hold initial={args.value}>
        {(value, set) => (
          <CodeField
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

/** A short script, colored as one types: no editor to load. */
export const Script = meta.story({})

Script.test("is written like any field", async ({ canvas, args, userEvent }) => {
  const field = canvas.getByRole("textbox", { name: "script.sh" })
  await userEvent.type(field, "ls")
  await expect(args.onChange).toHaveBeenLastCalledWith(expect.stringMatching(/ls$/))
})

export const ProblemLine = meta.story({ args: { invalid: true, problemLine: 4 } })

export const Json = meta.story({
  render: () => (
    <div className="max-w-2xl">
      <Hold initial={'{\n  "name": "review",\n  "depth": 2\n}'}>
        {(value, set) => (
          <JsonField
            aria-label="workflow.json"
            filename="workflow.json"
            value={value}
            onChange={set}
            tidy
            fine="It is a valid file."
          />
        )}
      </Hold>
    </div>
  ),
})
export const JsonWithProblems = meta.story({
  render: () => (
    <div className="max-w-2xl">
      <Hold initial={'{\n  "name": "review",\n  "depth": "two"\n}'}>
        {(value, set) => (
          <JsonField
            aria-label="workflow.json"
            value={value}
            onChange={set}
            invalid
            problems={[{ line: 3, at: "depth", words: "It is not a number." }]}
          />
        )}
      </Hold>
    </div>
  ),
})

/** A prompt: what it will be given is colored, and what nobody gives stands out. */
export const Prompt = meta.story({
  render: () => (
    <div className="max-w-2xl">
      <Hold initial={"Review {{change}} for {{team}}.\n\nLook at {{nobody}} first."}>
        {(value, set) => (
          <CodeEditor
            aria-label="Instructions"
            value={value}
            onChange={set}
            placeholders={["change", "team"]}
            header={<EditorBar file="instructions.md" hint="Type {{ to insert" />}
            minLines={6}
          />
        )}
      </Hold>
    </div>
  ),
})
export const PromptRead = meta.story({
  render: () => (
    <PromptBlock source={"Review {{change}} for {{team}}."} placeholders={["change", "team"]} />
  ),
})

/** One line that can point to what came before. */
export const References = meta.story({
  render: () => (
    <div className="max-w-2xl">
      <Hold initial="Review {{ start.change }} with {{ nope }}">
        {(value, set) => (
          <ReferenceField
            label="Title"
            value={value}
            onChange={set}
            known={(path) => path.startsWith("start.") || path.startsWith("nodes.")}
            groups={[
              {
                id: "start",
                label: "Start",
                icon: Play,
                tint: "violet",
                items: [{ path: "start.change", type: "Change" }],
              },
              {
                id: "ask",
                label: "Ask",
                icon: Workflow,
                tint: "amber",
                items: [{ path: "nodes.ask.scope" }],
              },
            ]}
          />
        )}
      </Hold>
    </div>
  ),
})
