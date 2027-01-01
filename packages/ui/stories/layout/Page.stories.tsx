import { GitMerge, Plus } from "lucide-react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Button,
  Card,
  Chip,
  GroupLabel,
  Page,
  PageHeader,
  RefreshButton,
  Row,
  Section,
  SectionHeader,
  SeeAll,
  StatusBadge,
} from "../../src/index.ts"

const meta = preview.meta({
  title: "Layout/Page",
  component: Page,
  subcomponents: { PageHeader, Section, SectionHeader, SeeAll, GroupLabel, RefreshButton },
  args: { children: null },
  parameters: { controls: { exclude: ["children", "header", "aside"] } },
})

/** A list: its title, what it is for, its actions, then sections. */
export const Index = meta.story({
  render: (args) => (
    <Page
      {...args}
      header={
        <PageHeader
          title="Merge requests"
          documentTitle="Merge requests"
          description="What waits for a review, a fix or a merge."
          actions={
            <>
              <RefreshButton onClick={() => {}} />
              <Button variant="primary" icon={Plus}>
                New
              </Button>
            </>
          }
        />
      }
    >
      <Section title="To review" count={2} seeAll="#all" description="Nobody looked at them yet.">
        <Card padding="none">
          <Row title="Fix the redirect after login" href="#1" meta={["team/api!42"]} />
          <Row title="Paginate the pipelines" href="#2" meta={["team/web!57"]} />
        </Card>
      </Section>
      <div>
        <GroupLabel count={1} tone="waiting">
          Waits for me
        </GroupLabel>
        <Row title="Update the contributing guide" href="#3" />
      </div>
    </Page>
  ),
})

Index.test("names the document", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("Merge requests")
  await expect(document.title).toContain("Merge requests")
})

/** The title of a part, and where the rest of it is. */
export const Headers = meta.story({
  render: () => (
    <div className="flex flex-col gap-6">
      <SectionHeader title="To review" count={12} description="Nobody looked at them yet." />
      <SectionHeader title="Merged" actions={<Button size="sm">Export</Button>} />
      <SeeAll href="#all" />
    </div>
  ),
})

/** One thing: where it is, its state, its facts. */
export const Detail = meta.story({
  render: (args) => (
    <Page
      {...args}
      header={
        <PageHeader
          size="detail"
          title="Fix the redirect after login"
          documentTitle="Fix the redirect"
          breadcrumb={[{ label: "Merge requests", href: "#mrs" }]}
          status={<StatusBadge tone="success" icon={GitMerge} label="Ready" />}
          chips={
            <>
              <Chip mono>team/api!42</Chip>
              <Chip mono>feat/login-redirect</Chip>
            </>
          }
          actions={<Button variant="primary">Merge</Button>}
        />
      }
      aside={
        <Card header={<span className="text-heading">About</span>}>
          <p className="text-body text-secondary">Opened by Ana, 3 h ago.</p>
        </Card>
      }
    >
      <p className="text-body">The redirect after login keeps its query now.</p>
    </Page>
  ),
})
