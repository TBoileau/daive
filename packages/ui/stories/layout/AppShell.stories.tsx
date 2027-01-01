import {
  Bot,
  Inbox,
  LayoutDashboard,
  MessagesSquare,
  Search,
  Settings,
  Sparkles,
} from "lucide-react"
import { useState } from "react"
import { expect, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  AppShell,
  Banner,
  BrandMark,
  Breadcrumb,
  Card,
  IconButton,
  LimitButton,
  Page,
  PageHeader,
  RailButton,
  Sidebar,
  type SidebarGroup,
} from "../../src/index.ts"

const GROUPS: ReadonlyArray<SidebarGroup> = [
  {
    key: "main",
    items: [
      { key: "home", label: "Overview", icon: LayoutDashboard, href: "#home" },
      { key: "inbox", label: "Inbox", icon: Inbox, href: "#inbox", badge: { count: 3 } },
      { key: "chat", label: "Conversations", icon: MessagesSquare, href: "#chat" },
      { key: "agents", label: "Agents", icon: Bot, href: "#agents" },
    ],
  },
]

const meta = preview.meta({
  title: "Layout/AppShell",
  component: AppShell,
  tags: ["new"],
  parameters: { layout: "fullscreen", docs: { story: { inline: false, height: "560px" } } },
  args: {
    location: "#home",
    sidebar: ({ rail }) => (
      <Sidebar
        aria-label="Main"
        groups={GROUPS}
        current="#home"
        rail={rail}
        header={
          <span className="flex items-center gap-2 text-heading">
            <BrandMark size="sm" />
            {rail ? null : "Daive"}
          </span>
        }
      />
    ),
    top: <Breadcrumb steps={[{ label: "Workspace", href: "#home" }]} />,
    topEnd: (
      <>
        <IconButton icon={Search} label="Search" />
        <IconButton icon={Settings} label="Settings" />
      </>
    ),
    children: (
      <Page header={<PageHeader title="Overview" documentTitle="Overview" />}>
        <div className="grid gap-4 sm:grid-cols-2">
          {["Waiting", "Running", "Done", "Planned"].map((name) => (
            <Card key={name} header={<span className="text-heading">{name}</span>}>
              <p className="text-body text-secondary">What is in it.</p>
            </Card>
          ))}
        </div>
      </Page>
    ),
  },
})

export const Default = meta.story({})

Default.test("folds its sidebar to icons", async ({ canvas, userEvent }) => {
  const nav = canvas.getByRole("navigation", { name: "Main" })
  const before = nav.getBoundingClientRect().width
  await userEvent.click(canvas.getByRole("button", { name: /sidebar|navigation|collapse/i }))
  await waitFor(() => expect(nav.getBoundingClientRect().width).toBeLessThan(before))
})

export const WithPanelAndBanner = meta.story({
  args: {
    banner: (
      <Banner tone="waiting" variant="page">
        Nothing is saved while the connection is down.
      </Banner>
    ),
    panel: <p className="p-4 text-body text-secondary">Details of what is picked.</p>,
    panelLabel: "Details",
  },
})

/** Too narrow for both: the panel waits behind its button. */
export const NarrowWithPanel = meta.story({
  ...WithPanelAndBanner.input,
  globals: { viewport: { value: "tablet", isRotated: false } },
})

NarrowWithPanel.test("opens its panel in a sheet", async ({ canvas, userEvent }) => {
  await expect(canvas.getByRole("heading", { name: "Overview" })).toBeVisible()
  await userEvent.click(canvas.getByRole("button", { name: "Details" }))
  await waitFor(() => expect(screen.getByRole("dialog", { name: "Details" })).toBeVisible())
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
})

/** Under 768 px the sidebar goes into a sheet. */
export const Phone = meta.story({
  globals: { viewport: { value: "phone", isRotated: false } },
})

Phone.test("opens its navigation in a sheet", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /navigation|menu/i }))
  await waitFor(() => expect(screen.getByRole("dialog")).toBeVisible())
  await expect(screen.getByRole("link", { name: /Inbox/ })).toBeVisible()
})

/** A bar on the right opens the assistant, and shows what goes on. */
export const WithAside = meta.story({
  render: function Render(args) {
    const [open, setOpen] = useState(false)
    return (
      <AppShell
        {...args}
        panelFolds
        panelOpen={open}
        onPanelOpenChange={setOpen}
        panelLabel="Dave"
        panel={<p className="p-4 text-body text-secondary">What do we do?</p>}
        aside={{
          label: "Tools",
          top: (
            <RailButton
              look="brand"
              icon={Sparkles}
              label="Dave"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            />
          ),
          foot: (
            <>
              <RailButton
                icon={MessagesSquare}
                label="Sessions"
                count={{ value: 2, tone: "accent", label: "2 under way" }}
              />
              <LimitButton label="Claude usage" share={0.42} />
            </>
          ),
        }}
      />
    )
  },
})

WithAside.test("folds and unfolds the panel", async ({ canvas, userEvent }) => {
  await expect(canvas.queryByText("What do we do?")).toBeNull()
  await userEvent.click(canvas.getByRole("button", { name: "Dave" }))
  await expect(await canvas.findByText("What do we do?")).toBeVisible()
  await userEvent.click(canvas.getByRole("button", { name: "Dave" }))
  await waitFor(() => expect(canvas.queryByText("What do we do?")).toBeNull())
})

/** The bar goes into the top one, and the panel into a sheet. */
export const PhoneWithAside = meta.story({
  ...WithAside.input,
  globals: { viewport: { value: "phone", isRotated: false } },
})

PhoneWithAside.test("opens the panel in a sheet", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Dave" }))
  await waitFor(() => expect(screen.getByRole("dialog", { name: "Dave" })).toBeVisible())
})
