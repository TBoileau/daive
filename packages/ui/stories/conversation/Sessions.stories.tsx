import { Plus } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, SessionList, StateMark, type WorkState } from "../../src/index.ts"
import { noControl } from "../support/args.ts"

const meta = preview.meta({
  title: "Conversation/SessionList",
  component: SessionList,
  tags: ["new"],
  args: {
    title: "Sessions",
    sessions: [
      {
        key: "a",
        title: "Paginate the pipelines",
        href: "#a",
        state: "working",
        place: "api, feat/pages",
        meta: "4 min",
        closeRefused: "It is at work: stop it first.",
      },
      { key: "b", title: "Write the release notes", href: "#b", state: "idle", place: "web" },
      {
        key: "c",
        title: "Fix the redirect after login, and everything that goes with it",
        href: "#c",
        state: "asksPermission",
        place: "api, fix/redirect",
        current: true,
      },
    ],
    onOpen: fn(),
    onClose: fn(),
    empty: "Nothing is under way.",
    footer: (
      <Button size="sm" icon={Plus}>
        New session
      </Button>
    ),
  },
  argTypes: { footer: noControl },
  decorators: [
    (Story) => (
      <div className="w-96 max-w-full rounded-2xl border border-default bg-overlay">
        <Story />
      </div>
    ),
  ],
})

export const Default = meta.story({})

Default.test("puts first what waits for me", async ({ canvas }) => {
  const [first] = canvas.getAllByRole("link")
  await expect(first).toHaveAccessibleName(/Asks for a permission Fix the redirect/)
})

Default.test("closes one, unless it works", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Close Write the release notes" }))
  await expect(args.onClose).toHaveBeenCalledWith("b")
  await userEvent.click(canvas.getByRole("button", { name: "Close Paginate the pipelines" }))
  await expect(args.onClose).toHaveBeenCalledOnce()
})

export const Empty = meta.story({ args: { sessions: [] } })

const STATES: ReadonlyArray<WorkState> = [
  "new",
  "working",
  "asksPermission",
  "asksQuestion",
  "asksPlan",
  "idle",
  "asleep",
  "done",
  "failed",
  "stopped",
]

/** Where a session or a run may be. */
export const States = meta.story({
  decorators: [
    (Story) => (
      <div className="bg-surface">
        <Story />
      </div>
    ),
  ],
  render: () => (
    <ul className="grid grid-cols-2 gap-3">
      {STATES.map((state) => (
        <li key={state}>
          <StateMark state={state} />
        </li>
      ))}
    </ul>
  ),
})
