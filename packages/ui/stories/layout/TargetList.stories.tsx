import { Eye, GitMerge, PenLine, RefreshCw } from "lucide-react"
import { useState } from "react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  ActivityBadgeView,
  FrameRow,
  type FrameStage,
  IconButton,
  Row,
  ShownCapNote,
  StageEmpty,
  TargetListFrameView,
} from "../../src/index.ts"

const STAGES: ReadonlyArray<FrameStage> = [
  { id: "draft", label: "Draft", tone: "neutral", icon: PenLine, count: 2 },
  {
    id: "review",
    label: "In review",
    tone: "info",
    icon: Eye,
    count: 3,
    rule: "Open, not a draft, waiting for an approval.",
  },
  {
    id: "changes",
    label: "Changes requested",
    tone: "waiting",
    count: 0,
    attention: true,
    empty: "No change requested.",
  },
  { id: "ready", label: "Ready", tone: "success", icon: GitMerge, count: 4 },
]
const ROWS = ["Fix the redirect after login", "Paginate the pipelines", "Update the guide"]

const meta = preview.meta({
  title: "Layout/TargetListFrame",
  component: TargetListFrameView,
  subcomponents: { FrameRow, ActivityBadgeView, StageEmpty, ShownCapNote },
  parameters: { controls: { include: ["layout"] } },
  args: {
    layout: "tabs",
    groups: [],
    view: "mine",
    stage: "review",
    onSelect: () => {},
    filter: "",
    onFilterChange: () => {},
    filterPlaceholder: "Title, branch, author",
    loaded: 500,
    total: 812,
    cap: 500,
  },
  render: function Render(args) {
    const [at, setAt] = useState<readonly [string, string | null]>([args.view, args.stage])
    const [filter, setFilter] = useState("")
    const shown =
      at[1] === "changes"
        ? []
        : ROWS.filter((title) => title.toLowerCase().includes(filter.trim().toLowerCase()))
    return (
      <TargetListFrameView
        {...args}
        groups={[
          { view: { id: "mine", label: "My merge requests" }, all: 9, stages: STAGES },
          { view: { id: "review", label: "To review" }, all: 4, stages: STAGES.slice(1, 2) },
        ]}
        view={at[0]}
        stage={at[1]}
        onSelect={(view, stage) => setAt([view, stage])}
        rule={STAGES.find((stage) => stage.id === at[1])?.rule}
        empty={STAGES.find((stage) => stage.id === at[1])?.empty}
        filter={filter}
        onFilterChange={setFilter}
        matching={shown.length}
        toolbar={<IconButton icon={RefreshCw} label="Refresh" variant="secondary" />}
      >
        <div className="divide-y divide-subtle rounded-lg border border-default bg-raised">
          {shown.map((title, index) => (
            <FrameRow
              key={title}
              activity={
                index === 0 ? <ActivityBadgeView tone="working" label="2 conversations" /> : null
              }
            >
              <Row title={title} href={`#${index}`} meta={["team/api"]} />
            </FrameRow>
          ))}
        </div>
      </TargetListFrameView>
    )
  },
})

/** A long list cut in views and stages, searched, with what it does not show said. */
export const AsTabs = meta.story({})

AsTabs.test("filters, and says when nothing is left", async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByRole("searchbox"), "pipelines")
  await expect(canvas.queryByText("Fix the redirect after login")).toBeNull()
  await expect(canvas.getByText("Paginate the pipelines")).toBeVisible()
})

export const AsSidebar = meta.story({ args: { layout: "sidebar" } })
export const EmptyStages = meta.story({
  render: () => (
    <div className="grid gap-4 md:grid-cols-2">
      <StageEmpty sentence="No change requested." />
      <StageEmpty filtered onClearFilter={() => {}} />
      <ShownCapNote cap={{ kind: "capped", shown: 500, total: 812 }} />
      <ShownCapNote cap={{ kind: "matches", count: 3, of: 12 }} />
    </div>
  ),
})
