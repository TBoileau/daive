import {
  Archive,
  Copy,
  Ellipsis,
  FilePen,
  FolderGit2,
  Monitor,
  Moon,
  Palette,
  Settings,
  Sun,
  Trash2,
} from "lucide-react"
import { useState } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { ContextMenu, IconButton, Menu, type MenuEntry } from "../../src/index.ts"
import { MENU_OPEN } from "../support/args.ts"

const copied = fn()

const ITEMS: ReadonlyArray<MenuEntry> = [
  { key: "copy", label: "Copy the path", icon: Copy, shortcut: "Mod+Shift+C", onSelect: copied },
  { key: "open", label: "Open in the editor", icon: FilePen, description: "VS Code" },
  {
    key: "move",
    label: "Move to",
    icon: FolderGit2,
    items: [
      { key: "api", label: "api" },
      { key: "web", label: "web" },
    ],
  },
  { type: "separator", key: "s1" },
  { key: "archive", label: "Archive", icon: Archive, disabledReason: "It still runs." },
  { key: "delete", label: "Delete", icon: Trash2, tone: "danger" },
]

const meta = preview.meta({
  title: "Overlays/Menu",
  component: Menu,
  subcomponents: { ContextMenu },
  parameters: MENU_OPEN,
  args: {
    trigger: <IconButton icon={Ellipsis} label="More" variant="secondary" />,
    items: ITEMS,
  },
  beforeEach: () => {
    copied.mockClear()
  },
})

export const Default = meta.story({})

Default.test("is used from the keyboard", async ({ canvas, userEvent }) => {
  const trigger = canvas.getByRole("button", { name: "More" })
  trigger.focus()
  await userEvent.keyboard("{Enter}")
  await waitFor(() => expect(screen.getByRole("menuitem", { name: /Copy the path/ })).toHaveFocus())
  await userEvent.keyboard("{Enter}")
  await expect(copied).toHaveBeenCalledOnce()
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
})

export const Opened = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "More" }))
    await waitFor(() => expect(screen.getByRole("menu")).toBeVisible())
  },
})

/** One checked among several: a sort, a theme. */
export const Checked = meta.story({
  render: function Checked(args) {
    const [sort, setSort] = useState("recent")
    return (
      <Menu
        {...args}
        items={[
          { type: "label", key: "sort", label: "Sort by" },
          {
            key: "recent",
            label: "Most recent",
            checked: sort === "recent",
            onSelect: () => setSort("recent"),
          },
          {
            key: "oldest",
            label: "Oldest",
            checked: sort === "oldest",
            onSelect: () => setSort("oldest"),
          },
        ]}
      />
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "More" }))
    await waitFor(() => expect(screen.getByRole("menu")).toBeVisible())
  },
})

/** The same entries under a right click. */
export const Context = meta.story({
  tags: ["new"],
  render: () => (
    <ContextMenu items={ITEMS} aria-label="Actions on the file">
      <div className="flex h-32 w-80 items-center justify-center rounded-lg border border-dashed border-strong text-small text-secondary">
        Right click here
      </div>
    </ContextMenu>
  ),
})

Context.test("opens where one clicks", async ({ canvas, userEvent }) => {
  await userEvent.pointer({ keys: "[MouseRight]", target: canvas.getByText("Right click here") })
  await userEvent.click(await screen.findByRole("menuitem", { name: /Copy the path/ }))
  await expect(copied).toHaveBeenCalledOnce()
})

/** What is blocked stays in its place, and says why. */
export const ContextWithBlockedLink = meta.story({
  tags: ["new"],
  render: () => (
    <ContextMenu
      aria-label="Actions on the report"
      items={[
        {
          key: "report",
          label: "Open the report",
          icon: FilePen,
          href: "#report",
          disabledReason: "It is being written.",
        },
      ]}
    >
      <div className="flex h-32 w-80 items-center justify-center rounded-lg border border-dashed border-strong text-small text-secondary">
        Right click here
      </div>
    </ContextMenu>
  ),
})

ContextWithBlockedLink.test("does not follow a link it blocks", async ({ canvas, userEvent }) => {
  const before = location.href
  await userEvent.pointer({ keys: "[MouseRight]", target: canvas.getByText("Right click here") })
  const item = await screen.findByRole("menuitem", { name: /Open the report/ })
  await expect(item).toHaveTextContent("It is being written.")
  await userEvent.click(item)
  await expect(location.href).toBe(before)
})

const themed = fn()

/** A small choice made in the menu, which stays open: the theme. */
export const Choice = meta.story({
  tags: ["new"],
  render: function Choice(args) {
    const [theme, setTheme] = useState("system")
    return (
      <Menu
        {...args}
        width="wide"
        items={[
          { key: "settings", label: "Settings", icon: Settings, href: "#settings" },
          { type: "separator", key: "line" },
          {
            type: "choice",
            key: "theme",
            label: "Theme",
            icon: Palette,
            value: theme,
            onChange: (next) => {
              themed(next)
              setTheme(next)
            },
            options: [
              { value: "system", label: "System", icon: Monitor },
              { value: "light", label: "Light", icon: Sun },
              { value: "dark", label: "Dark", icon: Moon },
            ],
          },
        ]}
      />
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "More" }))
    await waitFor(() => expect(screen.getByRole("menu")).toBeVisible())
  },
})

Choice.test("is made from the keyboard, and the menu stays", async ({ userEvent }) => {
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{Enter}")
  await expect(themed).toHaveBeenCalledWith("light")
  await expect(screen.getByRole("menuitemradio", { name: "Light" })).toBeChecked()
  await expect(screen.getByRole("menu")).toBeVisible()
})
