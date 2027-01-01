import { GitMerge, MessagesSquare, Moon, Plus, Settings } from "lucide-react"
import { useState } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Button,
  CommandPalette,
  type PaletteGroup,
  rankOptions,
  ShortcutSheet,
} from "../../src/index.ts"

const picked = fn()

const COMMANDS = [
  { id: "new", label: "New conversation", icon: Plus, shortcut: "Mod+N" },
  { id: "settings", label: "Open the settings", icon: Settings, shortcut: "Mod+," },
  { id: "theme", label: "Switch the theme", icon: Moon },
]
const PAGES = [
  { id: "p1", label: "Fix the redirect after login", detail: "api · feat/login-redirect" },
  { id: "p2", label: "Paginate the pipelines", detail: "web · feat/pipelines" },
]

const meta = preview.meta({
  title: "Overlays/CommandPalette",
  component: CommandPalette,
  subcomponents: { ShortcutSheet },
  parameters: { docs: { story: { inline: false, height: "520px" } } },
  args: { open: true, onOpenChange: fn(), query: "", onQueryChange: fn(), groups: [] },
  beforeEach: () => {
    picked.mockClear()
  },
  render: function Render(args) {
    const [open, setOpen] = useState(args.open)
    const [query, setQuery] = useState(args.query)
    const groups: ReadonlyArray<PaletteGroup> =
      args.groups.length > 0
        ? args.groups
        : [
            {
              id: "pages",
              heading: "Conversations",
              items: rankOptions(PAGES, query).map(({ option, ranges }) => ({
                ...option,
                ranges,
                icon: MessagesSquare,
                onSelect: () => picked(option.id),
              })),
            },
            {
              id: "commands",
              heading: "Commands",
              items: rankOptions(COMMANDS, query).map(({ option, ranges }) => ({
                ...option,
                ranges,
                onSelect: () => picked(option.id),
              })),
            },
          ]
    return (
      <>
        <Button shortcut="Mod+K" showShortcut onClick={() => setOpen(true)}>
          Search
        </Button>
        <CommandPalette
          {...args}
          open={open}
          onOpenChange={setOpen}
          query={query}
          onQueryChange={setQuery}
          groups={groups}
        />
      </>
    )
  },
})

/** Everything there is, from the keyboard. */
export const Default = meta.story({})

Default.test("finds, then does", async ({ userEvent }) => {
  await userEvent.type(await screen.findByRole("combobox"), "theme")
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1))
  await userEvent.keyboard("{Enter}")
  await expect(picked).toHaveBeenCalledWith("theme")
})

export const NothingFound = meta.story({
  args: { query: "zzz", emptyHint: "Type > for the commands." },
  // cmdk keeps its `listbox` when nothing is in it.
  parameters: {
    a11y: { config: { rules: [{ id: "aria-required-children", enabled: false }] } },
  },
})

/** Each group loads, fails or is cut on its own. */
export const GroupStates = meta.story({
  args: {
    groups: [
      {
        id: "pages",
        heading: "Conversations",
        items: PAGES.map((page) => ({ ...page, icon: MessagesSquare, onSelect: () => {} })),
        more: { count: 23, onShow: () => {} },
      },
      { id: "mrs", heading: "Merge requests", items: [], state: "loading" },
      {
        id: "docs",
        heading: "Documentation",
        items: [],
        state: { error: "The documentation did not answer." },
      },
    ],
  },
})

/** One item's own actions. */
export const Actions = meta.story({
  args: {
    trail: "Fix the redirect after login",
    onBack: fn(),
    groups: [
      {
        id: "actions",
        heading: "Actions",
        items: [{ id: "merge", label: "Merge", icon: GitMerge, onSelect: () => {} }],
      },
    ],
  },
})

export const Shortcuts = meta.story({
  render: () => (
    <ShortcutSheet
      open
      onOpenChange={() => {}}
      groups={[
        {
          id: "nav",
          title: "Navigation",
          shortcuts: [
            { id: "palette", label: "Open the palette", keys: "Mod+K" },
            { id: "sessions", label: "Go to the conversations", keys: ["g", "s"] },
            { id: "help", label: "Show the shortcuts", keys: "?" },
          ],
        },
        {
          id: "lists",
          title: "Lists",
          shortcuts: [
            { id: "next", label: "Next item", keys: "j" },
            { id: "previous", label: "Previous item", keys: "k" },
          ],
        },
      ]}
    />
  ),
})

Shortcuts.test("is searched", async ({ userEvent }) => {
  const dialog = await screen.findByRole("dialog")
  await expect(dialog).toHaveTextContent("Previous item")
  await userEvent.type(screen.getByRole("searchbox"), "palette")
  await waitFor(() => expect(dialog).not.toHaveTextContent("Previous item"))
})
