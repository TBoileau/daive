import { Bot, Folder } from "lucide-react"
import { useState } from "react"
import { expect, fn, screen } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  ConditionEditor,
  KindIcon,
  LaunchDialog,
  PlacePicker,
  type RunPlace,
} from "../../src/index.ts"
import { MENU_OPEN, noControl } from "../support/args.ts"

const Place = ({ notIsolated }: { readonly notIsolated?: string }) => {
  const [place, setPlace] = useState<RunPlace>(notIsolated === undefined ? "isolated" : "folder")
  return <PlacePicker value={place} onChange={setPlace} notIsolated={notIsolated} />
}

const meta = preview.meta({
  title: "Overlays/LaunchDialog",
  component: LaunchDialog,
  tags: ["new"],
  parameters: MENU_OPEN,
  args: {
    open: true,
    onOpenChange: fn(),
    title: "Start Code review",
    description: "On DAIVE-15, the redirect after login",
    tile: <KindIcon icon={Bot} tint="violet" size={36} label="Agent" />,
    workspaces: [
      { value: "api", label: "api", description: "~/Projects/api", icon: Folder },
      { value: "web", label: "web", description: "~/Projects/web", icon: Folder },
    ],
    workspace: "api",
    onWorkspaceChange: fn(),
    because: "From its rule: team is Daive.",
    place: <Place />,
    onLaunch: fn(),
  },
  argTypes: { tile: noControl, place: noControl, rule: noControl, children: noControl },
})

/** A rule of the workspace found it: nothing more to keep. */
export const Found = meta.story({})

Found.test("only launches", async ({ args, userEvent }) => {
  await expect(screen.queryByRole("button", { name: "Save and launch" })).toBeNull()
  await userEvent.click(screen.getByRole("button", { name: "Launch" }))
  await expect(args.onLaunch).toHaveBeenCalledWith(false)
})

/** No rule goes with it: the answer can be kept as one. */
export const NoRule = meta.story({
  args: {
    because: undefined,
    rule: (
      <ConditionEditor
        aria-label="Rule"
        fields={[
          {
            name: "team",
            label: "Team",
            type: "choice",
            options: [{ value: "daive", label: "Daive" }],
          },
        ]}
        conditions={[{ field: "team", operator: "is", values: ["daive"] }]}
        onChange={fn()}
      />
    ),
  },
})

NoRule.test("keeps the rule, or not", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("button", { name: "Save and launch" }))
  await expect(args.onLaunch).toHaveBeenLastCalledWith(true)
  await userEvent.click(screen.getByRole("button", { name: "Launch" }))
  await expect(args.onLaunch).toHaveBeenLastCalledWith(false)
})

export const NoWorkspace = meta.story({ args: { workspace: null, because: undefined } })

NoWorkspace.test("waits for one", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("button", { name: "Launch" }))
  await expect(args.onLaunch).not.toHaveBeenCalled()
})

/** A folder that is no repository has no copies. */
export const PlainFolder = meta.story({
  args: { place: <Place notIsolated="This folder is not a repository." /> },
})
export const Failed = meta.story({ args: { error: "This agent no longer exists." } })
