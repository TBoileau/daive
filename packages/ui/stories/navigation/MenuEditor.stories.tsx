import {
  Bot,
  CircleDot,
  GitPullRequest,
  House,
  LayoutDashboard,
  LogOut,
  Settings,
} from "lucide-react"
import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { MenuEditor, type MenuEditorProps } from "../../src/index.ts"

const meta = preview.meta({
  title: "Navigation/MenuEditor",
  component: MenuEditor,
  tags: ["new"],
  args: {
    "aria-label": "Menu",
    options: [
      { key: "home", label: "Home", icon: House, hint: "Page" },
      { key: "progress", label: "Progress of the milestone", icon: LayoutDashboard, hint: "Page" },
      { key: "issues", label: "Issues", icon: CircleDot },
      { key: "pulls", label: "Pull requests", icon: GitPullRequest },
      { key: "agents", label: "Agents", icon: Bot },
    ],
    value: ["home", "progress", "pulls"],
    fixed: [
      { key: "settings", label: "Settings", icon: Settings },
      { key: "leave", label: "Way out", icon: LogOut },
    ],
    onChange: fn(),
  },
  render: (args: MenuEditorProps) => {
    const Kept = () => {
      const [value, setValue] = useState(args.value)
      return (
        <MenuEditor
          {...args}
          value={value}
          onChange={(keys) => {
            setValue(keys)
            args.onChange(keys)
          }}
        />
      )
    }
    return <Kept />
  },
})

export const Default = meta.story({})
Default.test(
  "adds and takes out, and keeps the focus on it",
  async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add Issues to the menu" }))
    await expect(args.onChange).toHaveBeenLastCalledWith(["home", "progress", "pulls", "issues"])
    await expect(canvas.getByRole("button", { name: "Take Issues out of the menu" })).toHaveFocus()
    await userEvent.click(canvas.getByRole("button", { name: "Take Home out of the menu" }))
    await expect(args.onChange).toHaveBeenLastCalledWith(["progress", "pulls", "issues"])
    await expect(canvas.getByRole("button", { name: "Add Home to the menu" })).toHaveFocus()
  },
)
Default.test("is put in order with the keys", async ({ canvas, args, userEvent }) => {
  canvas.getByRole("button", { name: "Move Pull requests" }).focus()
  await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}")
  await expect(args.onChange).toHaveBeenLastCalledWith(["home", "pulls", "progress"])
})
Default.test("never offers to take out what stays", async ({ canvas }) => {
  await expect(canvas.queryByRole("button", { name: /Settings/ })).toBeNull()
})

export const Empty = meta.story({ args: { value: [] } })
export const AllOfIt = meta.story({
  args: { value: ["home", "progress", "issues", "pulls", "agents"] },
})
export const Narrow = meta.story({
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
})

/** What brings one of them is still loading. */
export const Missing = meta.story({ args: { value: ["home", "notes", "progress", "pulls"] } })
Missing.test("keeps its place whatever moves", async ({ canvas, args, userEvent }) => {
  canvas.getByRole("button", { name: /^Move Home/ }).focus()
  await userEvent.keyboard(" {ArrowDown} ")
  await expect(args.onChange).toHaveBeenLastCalledWith(["progress", "notes", "home", "pulls"])
})
