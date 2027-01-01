import { expect, fn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { TsEditor } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Content/TsEditor",
  component: TsEditor,
  args: {
    "aria-label": "script.ts",
    path: "script.ts",
    onChange: fn(),
    onDiagnostics: fn(),
    className: "h-72 rounded-lg border border-default overflow-hidden",
    value:
      'import { greet } from "greeter"\n\nconst name: string = 42\n\nconsole.log(greet(name))\n',
    libraries: [
      {
        specifier: "greeter",
        path: "node_modules/greeter/index.d.ts",
        content: "/** Says hello. */\nexport declare const greet: (name: string) => string\n",
      },
    ],
  },
  // Monaco is not ours: its own list of hidden widgets does not pass every rule.
  parameters: { a11y: { test: "todo" } },
  render: (args) => (
    <Hold initial={args.value}>
      {(value, set) => (
        <TsEditor
          {...args}
          value={value}
          onChange={(next) => {
            set(next)
            args.onChange(next)
          }}
        />
      )}
    </Hold>
  ),
})

/** TypeScript with its types and its errors, loaded only where it is shown. */
export const Default = meta.story({})

Default.test("finds the error", async ({ args }) => {
  await waitFor(
    () =>
      expect(args.onDiagnostics).toHaveBeenCalledWith(
        expect.arrayContaining([expect.objectContaining({ severity: "error", line: 3 })]),
      ),
    { timeout: 20_000 },
  )
})

export const ReadOnly = meta.story({ args: { readOnly: true } })
