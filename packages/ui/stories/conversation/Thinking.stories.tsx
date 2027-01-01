import { Bug, FileSearch, TestTube } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Suggestions, Thinking } from "../../src/index.ts"

const pick = fn()

const meta = preview.meta({
  title: "Conversation/Thinking",
  component: Thinking,
  subcomponents: { Suggestions },
  tags: ["new"],
  args: { children: "The query is dropped when the cookie is read. I look at who reads it." },
  beforeEach: () => {
    pick.mockClear()
  },
})

export const Active = meta.story({ args: { active: true } })
export const Ended = meta.story({ args: { durationMs: 12_000 } })

Ended.test("unfolds what it thought", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button"))
  await expect(canvas.getByText(/The query is dropped/)).toBeVisible()
})

/** What one could ask next. */
export const NextSteps = meta.story({
  render: () => (
    <Suggestions
      items={[
        { key: "tests", label: "Write the tests", icon: TestTube },
        { key: "review", label: "Review the change", icon: FileSearch },
        { key: "bug", label: "Look for a bug like it", icon: Bug },
      ]}
      onPick={pick}
    />
  ),
})

NextSteps.test("picks one", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Write the tests" }))
  await expect(pick).toHaveBeenCalledWith(expect.objectContaining({ key: "tests" }))
})
