import { CircleDot, GitPullRequest, Palette, ShieldCheck, Sparkles, Webhook } from "lucide-react"
import { expect, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { PageMenu, StatusDot } from "../../src/index.ts"

const meta = preview.meta({
  title: "Navigation/PageMenu",
  component: PageMenu,
  tags: ["new"],
  args: {
    "aria-label": "Settings",
    placesLabel: "Sections of Claude",
    current: "#general",
    groups: [
      {
        key: "own",
        items: [
          { href: "#general", label: "General", icon: Palette },
          {
            href: "#claude",
            label: "Claude Code",
            icon: Sparkles,
            places: [
              { href: "#claude/permissions", label: "Permissions", icon: ShieldCheck, count: 12 },
              { href: "#claude/hooks", label: "Hooks", icon: Webhook, count: 0 },
            ],
          },
        ],
      },
      {
        key: "plugins",
        title: "Plugins",
        items: [
          { href: "#issues", label: "Issues", icon: CircleDot },
          {
            href: "#pulls",
            label: "Pull Requests",
            icon: GitPullRequest,
            mark: <StatusDot tone="danger" label="Not running" size={6} />,
          },
        ],
      },
    ],
    children: <div className="h-48 rounded-xl border border-default p-4">The page shown</div>,
  },
})

export const Default = meta.story()

Default.test(
  "lights the item shown, and keeps the places of the others folded",
  async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "General" })).toHaveAttribute(
      "aria-current",
      "page",
    )
    await expect(canvas.getByRole("list", { name: "Plugins" })).toBeVisible()
    await expect(canvas.queryByRole("link", { name: /Hooks/ })).toBeNull()
  },
)

export const WithPlaces = meta.story({
  args: { current: "#claude", place: "#claude/permissions" },
})

WithPlaces.test("shows the places of the item, and what they hold", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Permissions 12" })).toHaveAttribute(
    "aria-current",
    "true",
  )
  await expect(canvas.getByRole("link", { name: "Hooks 0" })).toBeVisible()
})

/** Under 720 px: two buttons above the page. */
export const Narrow = meta.story({
  args: { current: "#claude", place: "#claude/hooks" },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
})

Narrow.test("opens every page from a button", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Claude Code" }))
  await expect(await screen.findByRole("menuitem", { name: "Pull Requests" })).toHaveAttribute(
    "href",
    "#pulls",
  )
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
})
