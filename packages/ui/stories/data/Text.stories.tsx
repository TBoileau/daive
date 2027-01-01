import { expect, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Dot, Highlight, MiddleTruncate, rangesOf, Tagline } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Data display/Text",
  component: MiddleTruncate,
  subcomponents: { Highlight, Dot, Tagline },
  args: {
    text: "~/code/design-system/packages/components/src/forms/SchemaFields.tsx",
    keepEnd: 18,
  },
})

/** Cut in the middle: the end of a path says more than its middle. */
export const Truncated = meta.story({
  render: (args) => (
    <div className="w-64 resize-x overflow-hidden rounded-lg border border-default p-2 font-mono text-mono">
      <MiddleTruncate {...args} />
    </div>
  ),
})

Truncated.test("keeps its end", async ({ canvasElement }) => {
  await waitFor(() => expect(canvasElement.textContent).toMatch(/…/))
  await expect(canvasElement.textContent).toContain("SchemaFields.tsx")
})

/** What a search matched. */
export const Matches = meta.story({
  render: () => (
    <Hold initial="login">
      {(query, set) => (
        <div className="flex flex-col items-start gap-3">
          <input
            aria-label="Query"
            value={query}
            onChange={(event) => set(event.target.value)}
            className="rounded-md border border-default bg-field px-2 py-1 text-body"
          />
          {["feat/login-redirect", "fix/logout", "docs/login"].map((name) => (
            <Highlight
              key={name}
              text={name}
              ranges={rangesOf(name, query)}
              className="font-mono text-mono"
            />
          ))}
        </div>
      )}
    </Hold>
  ),
})

export const Facts = meta.story({
  render: () => (
    <p className="flex items-center gap-1.5 text-small text-secondary">
      team/api
      <Dot />
      main
      <Dot />
      <Tagline>effort high</Tagline>
    </p>
  ),
})
