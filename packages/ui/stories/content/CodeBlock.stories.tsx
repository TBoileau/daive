import { Play } from "lucide-react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, CodeBlock } from "../../src/index.ts"
import { SAMPLE_CODE } from "../support/samples.ts"

const meta = preview.meta({
  title: "Content/CodeBlock",
  component: CodeBlock,
  args: { code: SAMPLE_CODE, language: "sh" },
  parameters: { controls: { exclude: ["action"] } },
})

export const Default = meta.story({})
export const WithFilename = meta.story({
  args: { filename: "scripts/ready.sh", lineNumbers: true },
})
export const Folded = meta.story({ args: { maxLines: 3 } })

Folded.test("shows the rest on demand", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /more line|show/i }))
  await expect(canvas.queryByRole("button", { name: /\d+ more line/i })).toBeNull()
})

export const WithAction = meta.story({
  args: {
    action: (
      <Button size="sm" variant="ghost" icon={Play}>
        Run
      </Button>
    ),
  },
})
export const TypeScript = meta.story({
  args: {
    language: "ts",
    code: 'const safe = (next: string) =>\n  next.startsWith("/") && !next.startsWith("//") ? next : "/" // stays here',
  },
})
export const Json = meta.story({
  args: { language: "json", code: '{\n  "name": "daive",\n  "count": 3,\n  "draft": false\n}' },
})
