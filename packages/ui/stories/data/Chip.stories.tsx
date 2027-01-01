import { FilePen, FolderGit2, GitBranch, GitMerge } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Chip } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Data display/Chip",
  component: Chip,
  args: { children: "feat/login-redirect", icon: GitBranch, mono: true },
  argTypes: { icon: iconArg },
})

export const Default = meta.story({})
export const AsLink = meta.story({
  args: { children: "team/api!42", icon: GitMerge, href: "#mr", dot: "success" },
})
export const Removable = meta.story({
  args: {
    children: "main",
    mono: false,
    icon: undefined,
    onRemove: fn(),
    removeLabel: "Remove main",
  },
})

Removable.test("is removed by its cross", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Remove main" }))
  await expect(args.onRemove).toHaveBeenCalledOnce()
})

export const Tints = meta.story({
  render: () => (
    <div className="flex flex-wrap gap-2">
      {(["violet", "sky", "emerald", "amber", "rose", "indigo", "teal", "zinc"] as const).map(
        (tint) => (
          <Chip key={tint} icon={tint === "zinc" ? FolderGit2 : FilePen} tint={tint}>
            {tint}
          </Chip>
        ),
      )}
      <Chip tone="waiting">waiting</Chip>
    </div>
  ),
})
