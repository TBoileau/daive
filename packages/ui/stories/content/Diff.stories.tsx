import { useState } from "react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Diff, type DiffRange, diffHunks, parsePatch } from "../../src/index.ts"
import { SAMPLE_PATCH } from "../support/samples.ts"

const meta = preview.meta({
  title: "Content/Diff",
  component: Diff,
  args: { hunks: parsePatch(SAMPLE_PATCH), path: "src/auth/redirect.ts" },
  parameters: { controls: { exclude: ["hunks", "below", "actions"] } },
})

/** Lines that did not change are folded; the words that did stand out. */
export const Unified = meta.story({})

/** A long run that did not change, in the middle of a file shown whole. */
export const FoldedRun = meta.story({
  args: {
    hunks: parsePatch(
      [
        "@@ -1,22 +1,22 @@",
        "-const first = 1",
        "+const first = 2",
        ...Array.from({ length: 20 }, (_, index) => ` const line${index + 2} = true`),
        "-const last = 1",
        "+const last = 2",
      ].join("\n"),
    ),
  },
})

FoldedRun.test("unfolds on demand", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /unchanged/i }))
  await expect(canvas.queryByRole("button", { name: /unchanged/i })).toBeNull()
  await expect(canvas.getByText(/line12/)).toBeVisible()
})

export const Split = meta.story({ args: { mode: "split" } })
export const Commented = meta.story({
  render: function Commented(args) {
    const [range, setRange] = useState<DiffRange>({ side: "new", start: 15, end: 15 })
    return (
      <Diff
        {...args}
        onComment={setRange}
        below={
          new Map([
            [
              `${range.side}:${range.end}`,
              <p key="note" className="text-small text-secondary">
                {`A note on line ${range.end}`}
              </p>,
            ],
          ])
        }
      />
    )
  },
})
/** An edit read from a conversation: nobody knows its line numbers. */
export const WithoutNumbers = meta.story({
  args: {
    path: undefined,
    numbered: false,
    hunks: diffHunks("const limit = 20\nconst page = 1\n", "const limit = 50\nconst page = 1\n"),
  },
})
export const Cut = meta.story({ args: { maxLines: 8, truncated: "Cut at 400 lines." } })
export const Empty = meta.story({ args: { hunks: [], path: "README.md" } })
