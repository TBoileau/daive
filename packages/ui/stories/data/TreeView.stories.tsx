import { FileCode, FileText, Folder, FolderGit2 } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { TreeView } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Data display/TreeView",
  component: TreeView,
  tags: ["new"],
  args: {
    "aria-label": "Files",
    onSelect: fn(),
    selected: "redirect" as string | null,
    defaultExpanded: ["api", "src"],
    nodes: [
      {
        id: "api",
        label: "api",
        icon: FolderGit2,
        children: [
          {
            id: "src",
            label: "src",
            icon: Folder,
            children: [
              { id: "redirect", label: "redirect.ts", icon: FileCode, meta: "+12" },
              { id: "session", label: "session.ts", icon: FileCode },
            ],
          },
          {
            id: "test",
            label: "test",
            icon: Folder,
            children: [{ id: "t", label: "redirect.test.ts" }],
          },
        ],
      },
      { id: "readme", label: "README.md", icon: FileText },
    ],
  },
  render: (args) => (
    <div className="max-w-xs">
      <Hold initial={args.selected ?? null}>
        {(selected, set) => (
          <TreeView
            {...args}
            selected={selected}
            onSelect={(node) => {
              set(node.id)
              args.onSelect?.(node)
            }}
          />
        )}
      </Hold>
    </div>
  ),
})

export const Default = meta.story({})

Default.test("opens, walks and picks from the keyboard", async ({ canvas, args, userEvent }) => {
  await userEvent.tab()
  await userEvent.keyboard("{Home}")
  await expect(canvas.getByRole("treeitem", { name: /^api/ })).toHaveFocus()
  await userEvent.keyboard("{ArrowLeft}")
  await expect(canvas.queryByRole("treeitem", { name: /redirect\.ts/ })).toBeNull()
  await userEvent.keyboard("{ArrowRight}{End}{Enter}")
  await expect(args.onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "readme" }))
})

export const Folded = meta.story({ args: { defaultExpanded: [], selected: null } })
