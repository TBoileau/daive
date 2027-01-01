import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { ConnectionTest } from "../../src/index.ts"
import { MINUTE, NOW } from "../support/args.ts"

const meta = preview.meta({
  title: "Forms/ConnectionTest",
  component: ConnectionTest,
  args: { result: null, pending: false, onRun: fn() },
  parameters: { controls: { exclude: ["result"] } },
})

export const NeverRun = meta.story({})

NeverRun.test("runs", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button"))
  await expect(args.onRun).toHaveBeenCalledOnce()
})

export const Pending = meta.story({ args: { pending: true } })
export const Passed = meta.story({
  args: {
    result: {
      ok: true,
      summary: "It works, with one thing missing.",
      facts: [
        { label: "Account", value: "Ada Lovelace (ada)", tone: "ok" },
        { label: "Scopes", value: "read_api · write_api is missing", tone: "warn" },
        { label: "Calls left", value: "1 980 / 2 000", tone: "neutral" },
      ],
      checkedAt: NOW - MINUTE,
    },
  },
})
export const Failed = meta.story({
  args: {
    result: {
      ok: false,
      summary: "The server refused the token.",
      facts: [{ label: "Answer", value: "401 Unauthorized", tone: "danger" }],
      checkedAt: NOW - MINUTE,
    },
  },
})
/** Something changed since: the result is about the past. */
export const Outdated = meta.story({
  args: { ...Passed.input.args, dirty: true },
})
