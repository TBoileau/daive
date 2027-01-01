import { FilePen, Globe, SquareTerminal } from "lucide-react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Button,
  CodeBlock,
  Diff,
  diffHunks,
  LogView,
  ToolCall,
  ToolCallPart,
} from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Conversation/ToolCall",
  component: ToolCall,
  subcomponents: { ToolCallPart },
  tags: ["new"],
  args: {
    title: "Run a command",
    target: "pnpm vitest run test/redirect.test.ts",
    icon: SquareTerminal,
    status: "done",
    meta: "8 s",
    children: (
      <>
        <ToolCallPart part="input">
          <CodeBlock bare language="sh" code="pnpm vitest run test/redirect.test.ts" />
        </ToolCallPart>
        <ToolCallPart part="output">
          <LogView aria-label="Output" empty="Nothing" text=" ✓ redirect.test.ts (12 tests) 84ms" />
        </ToolCallPart>
      </>
    ),
  },
  argTypes: { icon: iconArg },
  parameters: { controls: { exclude: ["children", "actions"] } },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
})

export const Done = meta.story({})

Done.test("unfolds what it did", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /Run a command/ }))
  await expect(canvas.getByText(/12 tests/)).toBeVisible()
})

export const Running = meta.story({ args: { status: "running", meta: "3 s" } })
export const Failed = meta.story({ args: { status: "failed", defaultOpen: true } })
/** It asks before it acts. */
export const AsksFirst = meta.story({
  args: {
    title: "Edit a file",
    target: "src/auth/redirect.ts",
    icon: FilePen,
    status: "pending",
    defaultOpen: true,
    meta: undefined,
    children: (
      <Diff
        numbered={false}
        hunks={diffHunks("return target\n", "return isSafe(target) ? target : home\n")}
      />
    ),
    actions: (
      <>
        <Button size="sm" variant="primary">
          Allow
        </Button>
        <Button size="sm">Deny</Button>
      </>
    ),
  },
})
export const Denied = meta.story({
  args: { title: "Read a page", target: "https://example.org", icon: Globe, status: "denied" },
})
