import {
  Bot,
  CalendarClock,
  Inbox,
  LayoutDashboard,
  MessagesSquare,
  Plug,
  Plus,
  Settings,
} from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Avatar, BrandMark, Sidebar, StatusDot } from "../../src/index.ts"

const create = fn()

const meta = preview.meta({
  title: "Navigation/Sidebar",
  component: Sidebar,
  tags: ["new"],
  parameters: { layout: "fullscreen" },
  args: {
    current: "#chat",
    "aria-label": "Main",
    header: (
      <span className="flex items-center gap-2 text-heading">
        <BrandMark size="sm" />
        Daive
      </span>
    ),
    groups: [
      {
        key: "main",
        items: [
          { key: "home", label: "Overview", icon: LayoutDashboard, href: "#home" },
          {
            key: "inbox",
            label: "Inbox",
            icon: Inbox,
            href: "#inbox",
            badge: { count: 3, tone: "waiting" },
          },
          {
            key: "chat",
            label: "Conversations",
            icon: MessagesSquare,
            href: "#chat",
            action: { label: "New conversation", icon: Plus, onClick: create },
            rows: [
              {
                key: "a",
                label: "Fix the redirect after login",
                href: "#chat/a",
                leading: <StatusDot tone="working" label="Working" />,
              },
              {
                key: "b",
                label: "Paginate the pipelines",
                href: "#chat/b",
                leading: <StatusDot tone="waiting" label="Waits for me" />,
              },
            ],
          },
        ],
      },
      {
        key: "automation",
        title: "Automation",
        items: [
          { key: "agents", label: "Agents", icon: Bot, href: "#agents", badge: { count: 7 } },
          {
            key: "plans",
            label: "Schedules",
            icon: CalendarClock,
            href: "#plans",
            badge: { count: 0 },
          },
        ],
      },
      { key: "plugins", title: "Plugins", items: [], pending: 2 },
    ],
    footer: (
      <span className="flex items-center gap-2 text-small text-secondary">
        <Avatar name="Ana Lopez" size="lg" />
        Ana Lopez
      </span>
    ),
  },
  beforeEach: () => {
    create.mockClear()
  },
  decorators: [
    (Story, { args }) => (
      <div
        className={`flex h-[640px] border-r border-subtle ${args.rail === true ? "w-14" : "w-64"}`}
      >
        <Story />
      </div>
    ),
  ],
})

export const Default = meta.story({})

Default.test("counts what there is, and what there is not", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: /^Schedules/ })).toHaveTextContent("0")
})

Default.test("marks the page and folds a group", async ({ canvas, userEvent }) => {
  await expect(canvas.getByRole("link", { name: /^Conversations/ })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await userEvent.click(canvas.getByRole("button", { name: /Automation/ }))
  await expect(canvas.queryByRole("link", { name: /Schedules/ })).toBeNull()
  await userEvent.click(canvas.getByRole("button", { name: "New conversation" }))
  await expect(create).toHaveBeenCalledOnce()
})

/** Icons only: the names are in tooltips, and read aloud. */
export const Rail = meta.story({
  args: {
    rail: true,
    header: <BrandMark size="sm" />,
    footer: <Avatar name="Ana Lopez" size="lg" />,
  },
})

Rail.test("keeps the names", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: /Inbox/ })).toBeVisible()
})

/** A count that could not be read says so, rather than a zero. */
export const UnreadableBadge = meta.story({
  args: {
    groups: [
      {
        key: "main",
        items: [
          {
            key: "settings",
            label: "Settings",
            icon: Settings,
            href: "#settings",
            badge: { count: 0, unreadable: "The count did not load." },
          },
          { key: "plug", label: "Connectors", icon: Plug, href: "#plug" },
        ],
      },
    ],
  },
})
