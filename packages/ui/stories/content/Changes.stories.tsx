import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Changes, diffStats, parsePatch } from "../../src/index.ts"
import { SAMPLE_PATCH } from "../support/samples.ts"

const hunks = parsePatch(SAMPLE_PATCH)
const { added, removed } = diffStats(hunks)
const change = (path: string) => ({ path, additions: added, deletions: removed, hunks })

const meta = preview.meta({
  title: "Content/Changes",
  component: Changes,
  tags: ["new"],
  args: {
    "aria-label": "Changed files",
    files: [
      change("src/auth/redirect.ts"),
      change("src/auth/session/store.ts"),
      change("README.md"),
      change("test/auth/redirect.test.ts"),
    ],
  },
  parameters: { controls: { exclude: ["files"] } },
})

/** Folders that hold only one folder are in one line; the diffs are in the order of the tree. */
export const Default = meta.story({})

Default.test("brings a file chosen in the tree into view", async ({ canvas, userEvent }) => {
  const file = canvas.getByRole("treeitem", { name: /^README\.md/ })
  await userEvent.click(file)
  await expect(file).toHaveAttribute("aria-selected", "true")
  const diff = canvas.getAllByRole("figure")[3]
  await expect(diff?.getBoundingClientRect().top).toBeLessThan(window.innerHeight)
})

Default.test("folds a folder and keeps its diffs", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("treeitem", { name: "test/auth" }))
  await expect(canvas.queryByRole("treeitem", { name: /redirect\.test\.ts/ })).toBeNull()
  await expect(canvas.getAllByRole("figure")).toHaveLength(4)
})

/** One file, whose lines are not there. */
export const NotShown = meta.story({
  args: {
    files: [
      { path: "logo.png", additions: 0, deletions: 0, hunks: [], truncated: "It is not text." },
    ],
  },
})

/** With less than 800 px, the tree is above. */
export const Narrow = meta.story({
  render: (args) => (
    <div className="max-w-md">
      <Changes {...args} />
    </div>
  ),
})
