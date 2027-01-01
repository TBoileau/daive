import { Eye, GitMerge, PenLine } from "lucide-react"
import { useState } from "react"
import { expect, screen } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { type FrameGroup, StageTabs, ViewNav, ViewSwitcher, ViewTabs } from "../../src/index.ts"

const GROUPS: ReadonlyArray<FrameGroup> = [
  {
    view: { id: "mine", label: "My merge requests" },
    all: 9,
    stages: [
      { id: "draft", label: "Draft", tone: "neutral", icon: PenLine, count: 2 },
      { id: "review", label: "In review", tone: "info", icon: Eye, count: 3 },
      { id: "changes", label: "Changes requested", tone: "waiting", count: 1, attention: true },
      { id: "ready", label: "Ready", tone: "success", icon: GitMerge, count: 4 },
    ],
  },
  { view: { id: "review", label: "To review" }, all: 4, stages: [] },
]

const meta = preview.meta({
  title: "Navigation/Views",
  component: ViewNav,
  subcomponents: { ViewSwitcher, ViewTabs, StageTabs },
  parameters: { controls: { disable: true } },
  args: {
    groups: GROUPS,
    view: "mine",
    stage: null,
    block: null,
    onSelect: () => {},
    onSelectBlock: () => {},
  },
})

/** Views down a side, each with its stages. */
export const Side = meta.story({
  render: function Side(args) {
    const [at, setAt] = useState<readonly [string, string | null]>(["mine", "review"])
    return (
      <div className="w-60">
        <ViewNav
          {...args}
          view={at[0]}
          stage={at[1]}
          onSelect={(view, stage) => setAt([view, stage])}
        />
      </div>
    )
  },
})

/** The same in a button, where there is no room for a side. */
export const Switcher = meta.story({
  render: function Switcher(args) {
    const [at, setAt] = useState<readonly [string, string | null]>(["mine", "review"])
    return (
      <ViewSwitcher
        groups={args.groups}
        block={null}
        onSelectBlock={() => {}}
        view={at[0]}
        stage={at[1]}
        onSelect={(view, stage) => setAt([view, stage])}
      />
    )
  },
})

Switcher.test("opens the views", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button"))
  await expect(await screen.findByText("To review")).toBeInTheDocument()
})

export const Stages = meta.story({
  render: function Stages(args) {
    const [at, setAt] = useState<readonly [string, string | null]>(["mine", "review"])
    return (
      <StageTabs
        groups={args.groups}
        view={at[0]}
        stage={at[1]}
        onChange={(view, stage) => setAt([view, stage])}
      />
    )
  },
})

export const AsTabs = meta.story({
  render: function AsTabs() {
    const [view, setView] = useState("mine")
    return (
      <ViewTabs
        aria-label="Views"
        value={view}
        onChange={setView}
        views={[
          { id: "mine", label: "My merge requests", count: 9 },
          { id: "review", label: "To review", count: 4 },
        ]}
      />
    )
  },
})
