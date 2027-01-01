import { GitMerge, RefreshCw } from "lucide-react"
import preview from "../../.storybook/preview.tsx"
import { Button, Card, IconButton, Row, WidgetCard } from "../../src/index.ts"

const meta = preview.meta({
  title: "Layout/Card",
  component: Card,
  subcomponents: { WidgetCard },
  args: { children: "What the card holds." },
  parameters: { controls: { exclude: ["header", "footer"] } },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
})

export const Default = meta.story({})
export const WithHeaderAndFooter = meta.story({
  args: {
    header: <span className="text-heading">Pipeline #8812</span>,
    footer: <Button size="sm">Run again</Button>,
  },
})
export const Interactive = meta.story({ args: { interactive: true } })
export const InDanger = meta.story({ args: { tone: "danger", children: "The deploy failed." } })

/** A tile of a dashboard: its title, its count, its own actions. */
export const Widget = meta.story({
  render: () => (
    <WidgetCard
      title="Merge requests"
      icon={GitMerge}
      tint="violet"
      count={2}
      actions={<IconButton icon={RefreshCw} label="Refresh" size="sm" />}
      padding="none"
    >
      <Row title="Fix the redirect after login" href="#1" density="single" />
      <Row title="Paginate the pipelines" href="#2" density="single" />
    </WidgetCard>
  ),
})
export const WidgetBusy = meta.story({
  render: () => (
    <WidgetCard title="Merge requests" icon={GitMerge} tint="violet" busy>
      Reading again.
    </WidgetCard>
  ),
})
