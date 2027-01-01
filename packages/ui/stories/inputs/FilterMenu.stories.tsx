import { ArrowDownWideNarrow, FolderGit2 } from "lucide-react"
import { expect, fn, screen } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Avatar, FilterMenu } from "../../src/index.ts"
import { iconArg, MENU_OPEN } from "../support/args.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Inputs/FilterMenu",
  component: FilterMenu,
  args: {
    label: "Project",
    icon: FolderGit2,
    value: [] as ReadonlyArray<string>,
    onChange: fn(),
    options: [
      { value: "api", label: "team/api", count: 12 },
      { value: "web", label: "team/web", count: 7 },
      { value: "infra", label: "platform/infra", count: 2 },
    ],
  },
  argTypes: { icon: iconArg },
  render: (args) => (
    <Hold initial={args.value}>
      {(value, set) => (
        <FilterMenu
          {...args}
          value={value}
          onChange={(next) => {
            set(next)
            args.onChange(next)
          }}
        />
      )}
    </Hold>
  ),
})

export const Nothing = meta.story({ parameters: MENU_OPEN })

Nothing.test("checks several without closing", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /Project/ }))
  await userEvent.click(await screen.findByText("team/api"))
  await userEvent.click(await screen.findByText("team/web"))
  await expect(args.onChange).toHaveBeenLastCalledWith(["api", "web"])
})

export const One = meta.story({ args: { value: ["api"] } })
export const Several = meta.story({ args: { value: ["api", "web"] } })
export const People = meta.story({
  args: {
    label: "Reviewer",
    value: ["ana"],
    options: [
      { value: "ana", label: "Ana Lopez", leading: <Avatar name="Ana Lopez" size="sm" /> },
      { value: "bob", label: "Bob Martin", leading: <Avatar name="Bob Martin" size="sm" /> },
    ],
  },
})
/** Exactly one: a sort. */
export const Sort = meta.story({
  args: {
    label: "Sort",
    icon: ArrowDownWideNarrow,
    mode: "single",
    value: ["recent"],
    options: [
      { value: "recent", label: "Most recent" },
      { value: "oldest", label: "Oldest" },
    ],
  },
})
