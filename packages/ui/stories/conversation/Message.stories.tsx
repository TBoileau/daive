import { Copy, FileText, RotateCcw } from "lucide-react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Markdown } from "../../src/content/index.ts"
import { Avatar, BrandMark, Chip, IconButton, Message } from "../../src/index.ts"

const meta = preview.meta({
  title: "Conversation/Message",
  component: Message,
  tags: ["new"],
  args: { from: "user", author: "Ana", children: "Can you fix the redirect after login?" },
  parameters: { controls: { exclude: ["avatar", "attachments", "actions", "children"] } },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
})

export const FromUser = meta.story({
  args: {
    avatar: <Avatar name="Ana Lopez" size="lg" />,
    time: "14:02",
    attachments: <Chip icon={FileText}>redirect.ts</Chip>,
  },
})

FromUser.test("names its author", async ({ canvas }) => {
  await expect(canvas.getByRole("article", { name: /Ana/ })).toBeVisible()
})

export const FromAssistant = meta.story({
  args: {
    from: "assistant",
    author: "Daive",
    avatar: <BrandMark size="sm" />,
    time: "14:03",
    children: (
      <Markdown
        source={
          "The redirect lost its query. I keep `next`, and refuse any address outside the app.\n\n- `redirect.ts` checks the address\n- one test covers each case"
        }
      />
    ),
    actions: (
      <>
        <IconButton icon={Copy} label="Copy" size="sm" />
        <IconButton icon={RotateCcw} label="Ask again" size="sm" />
      </>
    ),
  },
})
export const Streaming = meta.story({
  args: { from: "assistant", author: "Daive", streaming: true, children: "I am reading the code" },
})
export const System = meta.story({
  args: { from: "system", author: "System", children: "The conversation moved to feat/login." },
})
