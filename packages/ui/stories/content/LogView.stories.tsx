import preview from "../../.storybook/preview.tsx"
import { LogView } from "../../src/index.ts"

const meta = preview.meta({
  title: "Content/LogView",
  component: LogView,
  args: {
    "aria-label": "Log of the job",
    empty: "Nothing written yet.",
    text: "$ pnpm vitest run\n\n ✓ redirect.test.ts (12 tests) 84ms\n ✗ invoice.test.ts (3 tests) 41ms\n   Expected 3, received 2\n\nTests  1 failed | 14 passed",
  },
})

export const Default = meta.story({})
export const Empty = meta.story({ args: { text: "" } })
export const WithNote = meta.story({ args: { note: "Only the last 500 lines." } })
