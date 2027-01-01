import { GitMerge } from "lucide-react"
import { useEffect, useState } from "react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Markdown } from "../../src/content/index.ts"
import { Button, Chip } from "../../src/index.ts"
import { SAMPLE_MARKDOWN, WRITING_ANSWER } from "../support/samples.ts"

const meta = preview.meta({
  title: "Content/Markdown",
  component: Markdown,
  args: { source: SAMPLE_MARKDOWN },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
})

/** Text written by anyone: no raw HTML, no script, no address that is not safe. */
export const Conversation = meta.story({})

Conversation.test("drops what could run", async ({ canvas, canvasElement }) => {
  await expect(canvasElement.querySelector("script")).toBeNull()
  await expect(canvas.queryByRole("link", { name: "a bad link" })).toBeNull()
  await expect(canvas.getByRole("link", { name: /OWASP/ })).toHaveAttribute(
    "href",
    expect.stringContaining("https://owasp.org"),
  )
})

export const Docs = meta.story({ args: { variant: "docs", headingAnchors: true } })
export const Compact = meta.story({ args: { variant: "compact" } })
export const Folded = meta.story({ args: { fold: { maxHeight: 160 } } })
/** A reference in the text becomes a chip. */
export const References = meta.story({
  args: {
    source: "It follows team/api!42 and closes team/web!57.",
    references: (text) =>
      [...text.matchAll(/[\w-]+\/[\w-]+!\d+/g)].map((match) => ({
        start: match.index,
        end: match.index + match[0].length,
        chip: (
          <Chip icon={GitMerge} mono href="#mr">
            {match[0]}
          </Chip>
        ),
      })),
  },
})
/** Written as one reads: a finished block never moves again. */
export const Streaming = meta.story({
  render: function Streaming(args) {
    const [length, setLength] = useState(0)
    const writing = length < WRITING_ANSWER.length
    useEffect(() => {
      if (!writing) return
      const timer = setInterval(() => setLength((at) => at + 12), 30)
      return () => clearInterval(timer)
    }, [writing])
    return (
      <div className="flex flex-col items-start gap-3">
        <Button size="sm" onClick={() => setLength(0)}>
          Again
        </Button>
        <Markdown {...args} source={WRITING_ANSWER.slice(0, length)} streaming={writing} />
      </div>
    )
  },
})

Streaming.test("ends with the whole answer", async ({ canvas }) => {
  await canvas.findByText(/passes ten times in a row/, {}, { timeout: 8000 })
})
