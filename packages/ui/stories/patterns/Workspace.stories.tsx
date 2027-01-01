import {
  Bot,
  CalendarClock,
  Copy,
  FilePen,
  FolderGit2,
  GitBranch,
  GitMerge,
  Inbox,
  LayoutDashboard,
  MessagesSquare,
  Paperclip,
  Plus,
  Search,
  Settings,
  SquareTerminal,
  TestTube,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import { expect, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Markdown } from "../../src/content/index.ts"
import {
  AppShell,
  Aurora,
  Avatar,
  Badge,
  Board,
  BrandMark,
  Button,
  Card,
  Chip,
  Composer,
  Conversation,
  DataList,
  Diff,
  diffHunks,
  IconButton,
  LineChart,
  List,
  LogView,
  Message,
  Meter,
  moveCard,
  NumberTicker,
  Page,
  PageHeader,
  PreferenceCard,
  PreferenceRow,
  RelativeTime,
  Reveal,
  Row,
  Section,
  SegmentedControl,
  Select,
  Sidebar,
  type SidebarGroup,
  Sparkline,
  SpotlightCard,
  StatCard,
  StatGrid,
  StatusDot,
  Suggestions,
  Switch,
  Thinking,
  Timeline,
  ToolCall,
  ToolCallPart,
} from "../../src/index.ts"
import { HOUR, MINUTE, NOW } from "../support/args.ts"

const GROUPS: ReadonlyArray<SidebarGroup> = [
  {
    key: "main",
    items: [
      { key: "home", label: "Overview", icon: LayoutDashboard, href: "#home" },
      {
        key: "inbox",
        label: "Inbox",
        icon: Inbox,
        href: "#inbox",
        badge: { count: 3, tone: "waiting" },
      },
      {
        key: "chat",
        label: "Conversations",
        icon: MessagesSquare,
        href: "#chat",
        action: { label: "New conversation", icon: Plus, onClick: () => {} },
        rows: [
          {
            key: "a",
            label: "Fix the redirect after login",
            href: "#chat/a",
            leading: <StatusDot tone="working" label="Working" />,
          },
          {
            key: "b",
            label: "Paginate the pipelines",
            href: "#chat/b",
            leading: <StatusDot tone="waiting" label="Waits for me" />,
          },
        ],
      },
      { key: "board", label: "Tasks", icon: FolderGit2, href: "#board" },
    ],
  },
  {
    key: "automation",
    title: "Automation",
    items: [
      { key: "agents", label: "Agents", icon: Bot, href: "#agents" },
      { key: "plans", label: "Schedules", icon: CalendarClock, href: "#plans" },
    ],
  },
  {
    key: "more",
    items: [{ key: "settings", label: "Settings", icon: Settings, href: "#settings" }],
  },
]

const Shell = ({
  at,
  path,
  panel,
  layout,
  children,
}: {
  readonly at: string
  readonly path: string
  readonly panel?: ReactNode
  readonly layout?: "scroll" | "fill"
  readonly children: ReactNode
}) => (
  <AppShell
    location={at}
    layout={layout}
    panel={panel}
    panelLabel="Details"
    sidebar={({ rail }) => (
      <Sidebar
        aria-label="Main"
        groups={GROUPS}
        current={at}
        rail={rail}
        header={
          <span className="flex items-center gap-2 text-heading">
            <BrandMark size="sm" />
            {rail ? null : "Daive"}
          </span>
        }
        footer={
          <span className="flex items-center gap-2 text-small text-secondary">
            <Avatar name="Ana Lopez" size="lg" />
            {rail ? null : "Ana Lopez"}
          </span>
        }
      />
    )}
    top={<span className="text-body font-medium">{path}</span>}
    topEnd={
      <Button size="sm" variant="ghost" icon={Search} shortcut="Mod+K" showShortcut>
        Search
      </Button>
    }
  >
    {children}
  </AppShell>
)

const meta = preview.meta({
  title: "Patterns/App",
  tags: ["pattern", "!autodocs"],
  parameters: { layout: "fullscreen", controls: { disable: true } },
})

/** What opens an app: one question, what one may ask, where one was. */
export const Home = meta.story({
  render: function Home() {
    const [draft, setDraft] = useState("")
    return (
      <Shell at="#home" path="Overview">
        <Aurora className="min-h-full">
          <div className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-16">
            <div className="flex flex-col items-center gap-3 text-center">
              <BrandMark size="lg" />
              <h1 className="text-display-lg">What do we work on, Ana?</h1>
              <p className="text-body text-secondary">
                Three things wait for you, two conversations are at work.
              </p>
            </div>
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={() => setDraft("")}
              placeholder="Describe what you need"
              tools={
                <>
                  <IconButton icon={Paperclip} label="Attach a file" size="sm" />
                  <Chip icon={FolderGit2}>api</Chip>
                  <Chip icon={GitBranch} mono>
                    main
                  </Chip>
                </>
              }
            />
            <Reveal stagger className="grid gap-4 sm:grid-cols-3">
              {(
                [
                  [GitMerge, "Review a change", "4 wait for a review"],
                  [TestTube, "Write the tests", "Coverage went down in api"],
                  [CalendarClock, "Plan the week", "From what was not finished"],
                ] as const
              ).map(([Icon, title, hint]) => (
                <SpotlightCard key={title} href={`#${title}`}>
                  <Icon aria-hidden className="mb-3 size-5 text-accent" />
                  <p className="text-heading">{title}</p>
                  <p className="text-small text-secondary">{hint}</p>
                </SpotlightCard>
              ))}
            </Reveal>
          </div>
        </Aurora>
      </Shell>
    )
  },
})

/** Someone asks, it thinks, acts, and asks before it writes. */
export const Chat = meta.story({
  render: function Chat() {
    const [draft, setDraft] = useState("")
    const [allowed, setAllowed] = useState(false)
    return (
      <Shell
        at="#chat/a"
        path="Conversations"
        layout="fill"
        panel={
          <div className="flex flex-col gap-6 p-5">
            <h2 className="text-heading">This conversation</h2>
            <DataList
              layout="stacked"
              items={[
                { key: "Project", value: "team/api" },
                { key: "Branch", value: "feat/login-redirect", mono: true },
              ]}
            />
            <Meter
              label="Context"
              value={62}
              max={100}
              valueText="62 %"
              warnAt={0.75}
              dangerAt={0.9}
            />
            <Timeline
              aria-label="What happened"
              items={[
                { key: "edit", icon: FilePen, tone: "waiting", title: "Wants to edit a file" },
                { key: "tests", icon: TestTube, tone: "danger", title: "2 tests failed" },
                { key: "read", icon: Search, title: "Read 12 files" },
              ]}
            />
          </div>
        }
      >
        <Conversation
          aria-label="Fix the redirect after login"
          footer={
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={() => setDraft("")}
              onStop={() => {}}
              busy={allowed}
              placeholder="Answer, or ask for something else"
              tools={<IconButton icon={Paperclip} label="Attach a file" size="sm" />}
            />
          }
        >
          <Message from="user" author="Ana" time="14:02">
            After login, people land on the home page instead of the page they asked for. Can you
            fix it?
          </Message>
          <Message
            from="assistant"
            author="Daive"
            avatar={<BrandMark size="sm" />}
            time="14:03"
            actions={<IconButton icon={Copy} label="Copy" size="sm" />}
          >
            <div className="flex flex-col gap-4">
              <Thinking durationMs={12_000}>
                The query is dropped when the cookie is read. I look at who reads it.
              </Thinking>
              <Markdown
                source={
                  "The address asked for is lost in `redirect.ts`: it only keeps the path. I keep the query too, and **refuse any address outside the app**."
                }
              />
              <ToolCall
                title="Run a command"
                target="pnpm vitest run redirect"
                icon={SquareTerminal}
                status="failed"
                meta="8 s"
              >
                <ToolCallPart part="output">
                  <LogView
                    aria-label="Output"
                    empty="Nothing"
                    text={
                      " ✗ keeps the query\n ✗ refuses another site\n\nTests  2 failed | 10 passed"
                    }
                  />
                </ToolCallPart>
              </ToolCall>
              <ToolCall
                title="Edit a file"
                target="src/auth/redirect.ts"
                icon={FilePen}
                status={allowed ? "running" : "pending"}
                defaultOpen
                actions={
                  allowed ? undefined : (
                    <>
                      <Button size="sm" variant="primary" onClick={() => setAllowed(true)}>
                        Allow
                      </Button>
                      <Button size="sm">Deny</Button>
                    </>
                  )
                }
              >
                <Diff
                  numbered={false}
                  hunks={diffHunks(
                    "const target = url.pathname\nreturn target\n",
                    "const target = url.pathname + url.search\nreturn isInside(target) ? target : home\n",
                  )}
                />
              </ToolCall>
              <Suggestions
                items={[
                  { key: "why", label: "Why was it lost?" },
                  { key: "tests", label: "Show the tests" },
                ]}
                onPick={(item) => setDraft(String(item.label))}
              />
            </div>
          </Message>
        </Conversation>
      </Shell>
    )
  },
})

Chat.test("works once it is allowed", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Allow" }))
  await waitFor(() => expect(canvas.queryByRole("button", { name: "Allow" })).toBeNull())
  await expect(canvas.getByRole("button", { name: /stop/i })).toBeVisible()
})

export const ChatOnPhone = meta.story({
  globals: { viewport: { value: "phone", isRotated: false } },
  render: Chat.input.render as never,
})

/** Numbers, a trend, what happened last. */
export const Dashboard = meta.story({
  render: () => (
    <Shell at="#inbox" path="This week">
      <Page
        header={
          <PageHeader
            title="This week"
            documentTitle="This week"
            description="What moved in the projects I follow."
            actions={<Button icon={Plus}>Add a tile</Button>}
          />
        }
      >
        <StatGrid>
          <StatCard
            label="Merged"
            icon={GitMerge}
            tint="emerald"
            value={<NumberTicker value={38} />}
            hint={<Sparkline values={[3, 5, 4, 8, 6, 9, 12]} label="Up" tone="success" />}
          />
          <StatCard
            label="To review"
            icon={Search}
            tint="sky"
            value={4}
            hint="1 since this morning"
          />
          <StatCard label="Failed tests" icon={TestTube} tint="rose" value={2} hint="In api" />
          <StatCard label="Agents at work" icon={Bot} tint="violet" value={3} hint="2 h in all" />
        </StatGrid>
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <Card header={<span className="text-heading">Merge requests</span>}>
            <LineChart
              area
              height={240}
              ariaLabel="Merge requests per day"
              points={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x, index) => ({
                x,
                values: [[6, 9, 7, 12, 10, 3, 2][index] ?? 0, [4, 7, 8, 9, 11, 2, 1][index] ?? 0],
              }))}
              series={[
                { key: "opened", label: "Opened" },
                { key: "merged", label: "Merged" },
              ]}
            />
          </Card>
          <Card header={<span className="text-heading">Lately</span>}>
            <Timeline
              aria-label="Lately"
              items={[
                {
                  key: "a",
                  icon: GitMerge,
                  tone: "success",
                  title: "Login redirect merged",
                  time: <RelativeTime at={NOW - 4 * MINUTE} />,
                },
                {
                  key: "b",
                  icon: TestTube,
                  tone: "danger",
                  title: "Tests failed in api",
                  time: <RelativeTime at={NOW - HOUR} />,
                },
                {
                  key: "c",
                  icon: Bot,
                  title: "Reviewer ended",
                  time: <RelativeTime at={NOW - 3 * HOUR} />,
                },
              ]}
            />
          </Card>
        </div>
        <Section title="To review" count={2} seeAll="#all">
          <List
            aria-label="To review"
            items={["Keep the query after login", "Paginate the pipelines"]}
            getKey={(title) => title}
            renderRow={(title) => (
              <Row
                href={`#${title}`}
                leading={<GitMerge aria-hidden className="size-4 text-success-dot" />}
                title={title}
                badges={<Badge tone="info">In review</Badge>}
                meta={["team/api", <RelativeTime key="at" at={NOW - HOUR} />]}
              />
            )}
          />
        </Section>
      </Page>
    </Shell>
  ),
})

const TASKS = [
  { id: "a", title: "Keep the query after login", label: "api" },
  { id: "b", title: "Paginate the pipelines", label: "web" },
  { id: "c", title: "Write the migration guide", label: "docs" },
  { id: "d", title: "Retry a webhook that failed", label: "api" },
  { id: "e", title: "Dark mode of the emails", label: "web" },
]

export const Tasks = meta.story({
  render: function Tasks() {
    const [order, setOrder] = useState<Readonly<Record<string, ReadonlyArray<string>>>>({
      todo: ["a", "b"],
      doing: ["d"],
      review: ["e"],
      done: ["c"],
    })
    return (
      <Shell at="#board" path="Tasks">
        <Page header={<PageHeader title="Tasks" documentTitle="Tasks" />}>
          <Board
            aria-label="Tasks"
            getKey={(task) => task.id}
            nameOf={(task) => task.title}
            onMove={(id, to) => setOrder((before) => moveCard(before, id, to))}
            columns={(
              [
                ["todo", "To do", undefined],
                ["doing", "In progress", "working"],
                ["review", "In review", "info"],
                ["done", "Done", "success"],
              ] as const
            ).map(([id, title, tone]) => ({
              id,
              title,
              tone,
              items: (order[id] ?? []).flatMap((key) => TASKS.filter((task) => task.id === key)),
            }))}
            renderCard={(task) => (
              <div className="flex flex-col gap-3">
                <span className="text-body">{task.title}</span>
                <span className="flex items-center justify-between">
                  <Chip>{task.label}</Chip>
                  <Avatar name={task.id === "a" ? "Ana Lopez" : "Bob Martin"} labelled />
                </span>
              </div>
            )}
          />
        </Page>
      </Shell>
    )
  },
})

export const Preferences = meta.story({
  render: function Preferences() {
    const [notify, setNotify] = useState(true)
    const [theme, setTheme] = useState("system")
    const [model, setModel] = useState<string | null>("balanced")
    return (
      <Shell at="#settings" path="Settings">
        <Page header={<PageHeader title="Settings" documentTitle="Settings" />}>
          <Section title="Look">
            <PreferenceCard>
              <PreferenceRow
                title="Theme"
                description="System follows the computer."
                control={
                  <SegmentedControl
                    aria-label="Theme"
                    size="sm"
                    value={theme}
                    onChange={setTheme}
                    options={[
                      { value: "light", label: "Light" },
                      { value: "dark", label: "Dark" },
                      { value: "system", label: "System" },
                    ]}
                  />
                }
              />
            </PreferenceCard>
          </Section>
          <Section title="Work">
            <PreferenceCard>
              <PreferenceRow
                title="Effort"
                description="How long it thinks before it answers."
                control={
                  <Select
                    aria-label="Effort"
                    value={model}
                    onChange={setModel}
                    options={[
                      { value: "quick", label: "Quick" },
                      { value: "balanced", label: "Balanced" },
                      { value: "deep", label: "Deep" },
                    ]}
                  />
                }
              />
              <PreferenceRow
                title="Notifications"
                description="When something waits for an answer."
                control={
                  <Switch checked={notify} onChange={setNotify} label="Notifications" labelHidden />
                }
              />
            </PreferenceCard>
          </Section>
        </Page>
      </Shell>
    )
  },
})
