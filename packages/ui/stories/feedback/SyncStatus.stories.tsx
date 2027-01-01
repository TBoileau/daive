import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { SyncStatus } from "../../src/index.ts"

const meta = preview.meta({
  title: "Feedback/SyncStatus",
  component: SyncStatus,
  args: { tone: "success", label: "Up to date · 2 min ago", onRefresh: fn() },
})

export const Fresh = meta.story({})

Fresh.test("refreshes on demand", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button"))
  await expect(args.onRefresh).toHaveBeenCalledOnce()
})

export const Working = meta.story({
  args: { tone: "working", label: "Syncing", onRefresh: undefined },
})
export const Stale = meta.story({
  args: { tone: "waiting", label: "Reading from 3 h ago", detail: "Tries again every minute." },
})
export const Failed = meta.story({
  args: { tone: "danger", label: "The server does not answer", detail: "Last try 40 s ago." },
})
