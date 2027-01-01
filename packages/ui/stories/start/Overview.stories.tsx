import {
  Archive,
  Bell,
  Bot,
  Ellipsis,
  Eye,
  FileCode,
  Folder,
  GitBranch,
  GitMerge,
  Inbox,
  MessagesSquare,
  Plus,
  Rocket,
  SquareTerminal,
  Trash2,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Markdown } from "../../src/content/index.ts"
import {
  ActivityHeatmap,
  Aurora,
  Avatar,
  AvatarStack,
  Badge,
  Banner,
  BarChart,
  BrandMark,
  Breadcrumb,
  Button,
  ButtonColorPicker,
  Card,
  Checkbox,
  Chip,
  CodeBlock,
  CodeField,
  Combobox,
  CommandPalette,
  Composer,
  ConnectionTest,
  CopyButton,
  CountBadge,
  DaiveLoader,
  DataList,
  DateField,
  Dialog,
  Diff,
  Disclosure,
  DonutChart,
  DrawnCheck,
  diffHunks,
  Elapsed,
  EmptyState,
  Field,
  FileDrop,
  FilterButton,
  GraphCanvas,
  HoverCard,
  IconButton,
  IconPicker,
  InlineNotice,
  InlineStatus,
  Input,
  JsonTree,
  KindIcon,
  LineChart,
  List,
  ListField,
  LogView,
  Menu,
  Message,
  Meter,
  NumberField,
  NumberTicker,
  Pagination,
  Popover,
  PriorityIcon,
  ProgressBar,
  PulseDot,
  RadioGroup,
  RelativeTime,
  Ring,
  Row,
  SearchField,
  SecretField,
  SegmentedControl,
  SegmentedProgress,
  Select,
  Sheet,
  ShinyText,
  Skeleton,
  SkeletonText,
  Slider,
  Sparkline,
  Spinner,
  SplitButton,
  SpotlightCard,
  StatCard,
  StatusBadge,
  Stepper,
  Suggestions,
  Switch,
  SyncStatus,
  Table,
  Tabs,
  TagsInput,
  Textarea,
  Thinking,
  Timeline,
  Toaster,
  ToolCall,
  Tooltip,
  TreeView,
  TwoStepButton,
  toast,
  WorkingEdge,
} from "../../src/index.ts"
import { DAY, MINUTE, NOW } from "../support/args.ts"
import { Hold } from "../support/Hold.tsx"

const noop = () => {}

/** One component: its name leads to its page. `wide` takes the whole row. */
interface Tile {
  readonly name: string
  readonly page: string
  readonly wide?: boolean
  /** Takes the width of its tile, rather than its own. */
  readonly fill?: boolean
  readonly node: ReactNode
}

const PEOPLE = [{ name: "Ana Lopez" }, { name: "Bob Martin" }, { name: "Camille Durand" }]
const BRANCHES = [
  { value: "main", label: "main" },
  { value: "develop", label: "develop" },
]
const POINTS = ["Mon", "Tue", "Wed", "Thu", "Fri"].map((x, index) => ({
  x,
  values: [[6, 9, 7, 12, 10][index] ?? 0, [4, 7, 8, 9, 11][index] ?? 0],
}))
const SERIES = [
  { key: "opened", label: "Opened" },
  { key: "merged", label: "Merged" },
]

const PalettePreview = () => {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open the palette</Button>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        query={query}
        onQueryChange={setQuery}
        groups={[
          {
            id: "commands",
            heading: "Commands",
            items: [
              { id: "new", label: "New conversation", icon: Plus, onSelect: () => setOpen(false) },
            ],
          },
        ]}
      />
    </>
  )
}

const FAMILIES: ReadonlyArray<readonly [string, ReadonlyArray<Tile>]> = [
  [
    "Actions",
    [
      {
        name: "Button",
        page: "actions-button",
        node: (
          <>
            <Button variant="primary" icon={Plus}>
              Create
            </Button>
            <Button>Cancel</Button>
            <Button variant="ghost">Later</Button>
          </>
        ),
      },
      {
        name: "IconButton",
        page: "actions-iconbutton",
        node: (
          <>
            <IconButton icon={Bell} label="Notifications" />
            <IconButton icon={Archive} label="Archive" variant="secondary" />
          </>
        ),
      },
      {
        name: "SplitButton",
        page: "actions-splitbutton",
        node: (
          <SplitButton
            variant="primary"
            onClick={noop}
            menuLabel="Other ways to merge"
            items={[{ key: "squash", label: "Squash, then merge" }]}
          >
            Merge
          </SplitButton>
        ),
      },
      { name: "CopyButton", page: "actions-copybutton", node: <CopyButton value="main" /> },
      {
        name: "TwoStepButton",
        page: "actions-twostepbutton",
        node: <TwoStepButton label="Delete" confirmLabel="Yes, delete" onConfirm={noop} />,
      },
      {
        name: "FilterButton",
        page: "actions-filterbutton",
        node: <FilterButton label="To review" active onClick={noop} count={4} />,
      },
    ],
  ],
  [
    "Inputs",
    [
      { name: "Input", page: "inputs-input", node: <Input aria-label="Name" placeholder="Name" /> },
      {
        name: "Textarea",
        page: "inputs-textarea",
        node: <Textarea aria-label="Notes" placeholder="Notes" rows={2} />,
      },
      {
        name: "SearchField",
        page: "inputs-searchfield",
        node: (
          <Hold initial="">
            {(value, set) => (
              <SearchField aria-label="Search" value={value} onChange={set} placeholder="Search" />
            )}
          </Hold>
        ),
      },
      {
        name: "Checkbox",
        page: "inputs-checkbox",
        node: (
          <Hold initial={true}>
            {(value, set) => (
              <Checkbox
                checked={value}
                onChange={(next) => set(next === true)}
                label="Run the tests"
              />
            )}
          </Hold>
        ),
      },
      {
        name: "Switch",
        page: "inputs-switch",
        node: (
          <Hold initial={true}>
            {(value, set) => <Switch checked={value} onChange={set} label="Notify me" />}
          </Hold>
        ),
      },
      {
        name: "RadioGroup",
        page: "inputs-radiogroup",
        node: (
          <Hold initial="review">
            {(value, set) => (
              <RadioGroup
                aria-label="Mode"
                value={value}
                onChange={set}
                options={[
                  { value: "review", label: "Only review" },
                  { value: "fix", label: "Review and fix" },
                ]}
              />
            )}
          </Hold>
        ),
      },
      {
        name: "SegmentedControl",
        page: "inputs-segmentedcontrol",
        node: (
          <Hold initial="all">
            {(value, set) => (
              <SegmentedControl
                aria-label="State"
                value={value}
                onChange={set}
                options={[
                  { value: "all", label: "All" },
                  { value: "mine", label: "Mine" },
                ]}
              />
            )}
          </Hold>
        ),
      },
      {
        name: "Select",
        page: "inputs-select",
        node: (
          <Hold initial={"main" as string | null}>
            {(value, set) => (
              <Select aria-label="Branch" value={value} onChange={set} options={BRANCHES} />
            )}
          </Hold>
        ),
      },
      {
        name: "Combobox",
        page: "inputs-combobox",
        fill: true,
        node: (
          <Hold initial={"develop" as string | null}>
            {(value, set) => (
              <Combobox aria-label="Base" value={value} onChange={set} options={BRANCHES} />
            )}
          </Hold>
        ),
      },
      {
        name: "NumberField",
        page: "inputs-numberfield",
        node: (
          <Hold initial={30 as number | null}>
            {(value, set) => (
              <NumberField aria-label="Time limit" value={value} onChange={set} unit="s" />
            )}
          </Hold>
        ),
      },
      {
        name: "Slider",
        page: "inputs-slider",
        node: (
          <Hold initial={40 as number | readonly [number, number]}>
            {(value, set) => <Slider aria-label="Depth" value={value} onChange={set} />}
          </Hold>
        ),
      },
      {
        name: "TagsInput",
        page: "inputs-tagsinput",
        node: (
          <Hold initial={["bug", "api"] as ReadonlyArray<string>}>
            {(value, set) => <TagsInput aria-label="Labels" value={value} onChange={set} />}
          </Hold>
        ),
      },
      {
        name: "DateField",
        page: "inputs-datefield",
        node: (
          <Hold initial={"2027-01-12" as string | null}>
            {(value, set) => <DateField aria-label="Due" value={value} onChange={set} />}
          </Hold>
        ),
      },
      {
        name: "IconPicker",
        page: "inputs-iconpicker",
        node: (
          <Hold initial={null as string | null}>
            {(value, set) => <IconPicker aria-label="Icon" value={value} onChange={set} />}
          </Hold>
        ),
      },
      {
        name: "ButtonColorPicker",
        page: "inputs-buttoncolorpicker",
        node: (
          <Hold initial={"sky" as string | null}>
            {(value, set) => <ButtonColorPicker aria-label="Color" value={value} onChange={set} />}
          </Hold>
        ),
      },
    ],
  ],
  [
    "Forms",
    [
      {
        name: "Field",
        page: "forms-field",
        fill: true,
        node: (
          <Field label="Project" help="Shown in the lists." required>
            {(ids) => <Input id={ids.id} aria-describedby={ids.describedBy} defaultValue="api" />}
          </Field>
        ),
      },
      {
        name: "ListField",
        page: "forms-listfield",
        fill: true,
        node: (
          <Hold initial={["main"] as ReadonlyArray<string>}>
            {(value, set) => <ListField aria-label="Branches" value={value} onChange={set} mono />}
          </Hold>
        ),
      },
      {
        name: "SecretField",
        wide: true,
        page: "forms-secretfield",
        fill: true,
        node: (
          <SecretField
            aria-label="Token"
            status={{ set: true, hint: "4f2a", updatedAt: NOW - 3 * DAY }}
            onSave={async () => {}}
            onClear={async () => {}}
          />
        ),
      },
      {
        name: "ConnectionTest",
        page: "forms-connectiontest",
        node: <ConnectionTest result={null} pending={false} onRun={noop} />,
      },
      {
        name: "FileDrop",
        page: "forms-filedrop",
        fill: true,
        node: <FileDrop aria-label="Attachments" files={[]} onChange={noop} />,
      },
      {
        name: "CodeField",
        page: "forms-code-fields",
        fill: true,
        node: (
          <Hold initial={"pnpm install\npnpm test # all of them"}>
            {(value, set) => (
              <CodeField aria-label="script.sh" language="sh" value={value} onChange={set} />
            )}
          </Hold>
        ),
      },
    ],
  ],
  [
    "Data display",
    [
      {
        name: "Badge",
        page: "data-display-badge",
        node: (
          <>
            <Badge tone="success">Passed</Badge>
            <StatusBadge tone="working" icon={DaiveLoader} label="Working" spinning />
            <CountBadge count={3} tone="waiting" label="3 wait for me" />
          </>
        ),
      },
      {
        name: "Chip",
        page: "data-display-chip",
        node: (
          <Chip icon={GitBranch} mono>
            feat/login
          </Chip>
        ),
      },
      {
        name: "Avatar",
        page: "data-display-avatar",
        node: (
          <>
            <Avatar name="Ana Lopez" size="xl" />
            <AvatarStack people={PEOPLE} />
          </>
        ),
      },
      {
        name: "KindIcon",
        page: "data-display-kindicon",
        node: (
          <>
            <KindIcon icon={GitMerge} tint="violet" label="Merge request" />
            <KindIcon icon={Bot} tint="sky" label="Agent" />
            <PriorityIcon priority={1} label="Urgent" />
          </>
        ),
      },
      {
        name: "StatCard",
        page: "data-display-statcard",
        fill: true,
        node: <StatCard label="To review" icon={Eye} tint="sky" value={4} hint="1 is late" />,
      },
      {
        name: "Progress",
        page: "data-display-progress",
        node: (
          <div className="flex w-full flex-col gap-3">
            <ProgressBar value={3} max={5} label="3 of 5" />
            <SegmentedProgress
              segments={["success", "success", "working", "neutral"]}
              done={2}
              label="2 of 4"
            />
            <Meter label="Context" value={62} max={100} valueText="62 %" />
          </div>
        ),
      },
      {
        name: "Ring",
        page: "data-display-progress",
        node: <Ring share={0.64} label="64 %" className="size-12" />,
      },
      {
        name: "Time",
        page: "data-display-time",
        node: (
          <span className="flex gap-4 text-body">
            <RelativeTime at={NOW - 3 * MINUTE} />
            <Elapsed from={NOW - 72_000} until={NOW} />
          </span>
        ),
      },
      {
        name: "DataList",
        page: "data-display-datalist",
        fill: true,
        node: (
          <DataList
            items={[
              { key: "Account", value: "ada", tone: "ok" },
              { key: "Expires", value: "in 12 days", tone: "warn" },
            ]}
          />
        ),
      },
      {
        name: "Timeline",
        page: "data-display-timeline",
        node: (
          <Timeline
            aria-label="What happened"
            items={[
              { key: "a", icon: Rocket, tone: "working", title: "Deploying" },
              { key: "b", icon: GitMerge, tone: "success", title: "Merged" },
            ]}
          />
        ),
      },
      {
        name: "TreeView",
        page: "data-display-treeview",
        node: (
          <TreeView
            aria-label="Files"
            className="w-full"
            defaultExpanded={["src"]}
            selected="b"
            nodes={[
              {
                id: "src",
                label: "src",
                icon: Folder,
                children: [
                  { id: "b", label: "redirect.ts", icon: FileCode },
                  { id: "c", label: "session.ts", icon: FileCode },
                ],
              },
            ]}
          />
        ),
      },
      {
        name: "JsonTree",
        page: "data-display-jsontree",
        node: <JsonTree label="answer" openTo={2} value={{ id: 42, draft: false }} />,
      },
      {
        name: "List",
        page: "data-display-list",
        wide: true,
        node: (
          <List
            aria-label="Conversations"
            className="w-full"
            items={["Fix the redirect after login", "Paginate the pipelines"]}
            getKey={(title) => title}
            renderRow={(title) => (
              <Row
                href={`#${title}`}
                leading={<MessagesSquare aria-hidden className="size-4" />}
                title={title}
                meta={["api", "2 min ago"]}
              />
            )}
          />
        ),
      },
      {
        name: "Table",
        page: "data-display-table",
        fill: true,
        wide: true,
        node: (
          <Table
            label="Checks"
            columns={[
              { key: "check", label: "Check" },
              { key: "state", label: "State" },
            ]}
            rows={[
              { check: "Unit tests", state: <Badge tone="success">Passed</Badge> },
              { check: "Coverage", state: <Badge tone="danger">Down</Badge> },
            ]}
          />
        ),
      },
    ],
  ],
  [
    "Feedback",
    [
      {
        name: "Banner",
        page: "feedback-banner",
        fill: true,
        wide: true,
        node: (
          <div className="flex w-full flex-col gap-2">
            <Banner tone="info">A new version is ready.</Banner>
            <InlineNotice tone="danger">Nobody can reach this address.</InlineNotice>
          </div>
        ),
      },
      {
        name: "EmptyState",
        page: "feedback-emptystate",
        fill: true,
        wide: true,
        node: (
          <EmptyState
            icon={Inbox}
            title="Nothing waits for me"
            description="What needs an answer comes here."
          />
        ),
      },
      {
        name: "Spinner",
        page: "feedback-spinner",
        node: (
          <>
            <Spinner label="Loading" size={20} />
            <DaiveLoader aria-hidden className="size-7 animate-rock text-working" />
          </>
        ),
      },
      {
        name: "Skeleton",
        page: "feedback-skeleton",
        node: (
          <div className="flex w-full flex-col gap-3">
            <Skeleton className="h-6 w-1/2" />
            <SkeletonText lines={2} />
          </div>
        ),
      },
      { name: "InlineStatus", page: "feedback-inlinestatus", node: <InlineStatus state="saved" /> },
      {
        name: "SyncStatus",
        page: "feedback-syncstatus",
        node: <SyncStatus tone="success" label="Up to date" onRefresh={noop} />,
      },
    ],
  ],
  [
    "Overlays",
    [
      {
        name: "Menu",
        page: "overlays-menu",
        node: (
          <Menu
            trigger={<IconButton icon={Ellipsis} label="More" variant="secondary" />}
            items={[
              { key: "archive", label: "Archive", icon: Archive },
              { key: "delete", label: "Delete", icon: Trash2, tone: "danger" },
            ]}
          />
        ),
      },
      {
        name: "Popover",
        page: "overlays-popover",
        node: (
          <Popover trigger={<Button>Share</Button>} aria-label="Share" className="p-4">
            What one shares.
          </Popover>
        ),
      },
      {
        name: "HoverCard",
        page: "overlays-popover",
        node: (
          <HoverCard
            trigger={
              <a href="#ana" className="text-body text-link underline">
                Ana Lopez
              </a>
            }
          >
            14 reviews this month
          </HoverCard>
        ),
      },
      {
        name: "Tooltip",
        page: "overlays-tooltip",
        node: (
          <Tooltip content="Opens the palette">
            <Button variant="ghost">Search</Button>
          </Tooltip>
        ),
      },
      {
        name: "Dialog",
        page: "overlays-dialog",
        node: (
          <Hold initial={false}>
            {(open, set) => (
              <>
                <Button onClick={() => set(true)}>Open a dialog</Button>
                <Dialog open={open} onOpenChange={set} title="Rename the project">
                  <Input aria-label="Name" defaultValue="api" />
                </Dialog>
              </>
            )}
          </Hold>
        ),
      },
      {
        name: "Sheet",
        page: "overlays-sheet",
        node: (
          <Hold initial={false}>
            {(open, set) => (
              <>
                <Button onClick={() => set(true)}>Open a sheet</Button>
                <Sheet open={open} onOpenChange={set} title="Details">
                  What is beside the page.
                </Sheet>
              </>
            )}
          </Hold>
        ),
      },
      {
        name: "CommandPalette",
        page: "overlays-commandpalette",
        node: <PalettePreview />,
      },
      {
        name: "Toast",
        page: "feedback-toast",
        node: (
          <Button onClick={() => toast({ tone: "success", title: "Merged into main" })}>
            Send a toast
          </Button>
        ),
      },
    ],
  ],
  [
    "Navigation",
    [
      {
        name: "Tabs",
        page: "navigation-tabs",
        node: (
          <Hold initial="overview">
            {(value, set) => (
              <Tabs
                aria-label="Change"
                value={value}
                onChange={set}
                items={[
                  { value: "overview", label: "Overview" },
                  { value: "changes", label: "Changes", count: 4 },
                ]}
              />
            )}
          </Hold>
        ),
      },
      {
        name: "Breadcrumb",
        page: "navigation-breadcrumb",
        fill: true,
        node: (
          <Breadcrumb
            steps={[
              { label: "Projects", href: "#p" },
              { label: "api", href: "#a" },
            ]}
          />
        ),
      },
      {
        name: "Pagination",
        page: "navigation-pagination",
        wide: true,
        node: (
          <Hold initial={4}>
            {(page, set) => <Pagination page={page} pageCount={12} onChange={set} />}
          </Hold>
        ),
      },
      {
        name: "Stepper",
        page: "navigation-stepper",
        wide: true,
        node: (
          <Stepper
            aria-label="Setup"
            className="w-full"
            current={1}
            steps={[
              { id: "folder", title: "Folder" },
              { id: "account", title: "Account" },
              { id: "done", title: "Ready" },
            ]}
          />
        ),
      },
    ],
  ],
  [
    "Layout",
    [
      {
        name: "Disclosure",
        page: "layout-disclosure",
        node: (
          <Disclosure title="See the details" className="w-full">
            What was hidden.
          </Disclosure>
        ),
      },
      {
        name: "Card",
        page: "layout-card",
        fill: true,
        node: <Card header={<span className="text-heading">Pipeline</span>}>It passed.</Card>,
      },
      ...[
        ["AppShell", "layout-appshell"],
        ["Page", "layout-page"],
        ["SplitPane", "layout-splitpane"],
        ["TargetListFrame", "layout-targetlistframe"],
      ].map(([name = "", page = ""]) => ({
        name,
        page,
        node: <span className="text-small text-secondary">Takes the page: see it there.</span>,
      })),
    ],
  ],
  [
    "Content",
    [
      {
        name: "CodeBlock",
        page: "content-codeblock",
        fill: true,
        node: <CodeBlock language="ts" code={'const next = safe(target) ?? "/"'} />,
      },
      {
        name: "Markdown",
        page: "content-markdown",
        node: <Markdown source={"The **redirect** keeps its `query` now."} />,
      },
      {
        name: "Diff",
        page: "content-diff",
        fill: true,
        wide: true,
        node: (
          <Diff numbered={false} hunks={diffHunks("const limit = 20\n", "const limit = 50\n")} />
        ),
      },
      {
        name: "LogView",
        page: "content-logview",
        fill: true,
        wide: true,
        node: <LogView aria-label="Log" empty="Nothing" text={"$ pnpm test\n ✓ 12 tests passed"} />,
      },
    ],
  ],
  [
    "Conversation",
    [
      {
        name: "Message",
        page: "conversation-message",
        fill: true,
        wide: true,
        node: (
          <Message from="user" author="Ana" time="14:02">
            Can you fix the redirect?
          </Message>
        ),
      },
      {
        name: "Composer",
        page: "conversation-composer",
        wide: true,
        node: (
          <Hold initial="">
            {(value, set) => (
              <Composer
                className="w-full"
                value={value}
                onChange={set}
                onSend={() => set("")}
                placeholder="Ask for something"
              />
            )}
          </Hold>
        ),
      },
      {
        name: "ToolCall",
        page: "conversation-toolcall",
        fill: true,
        wide: true,
        node: (
          <ToolCall
            title="Run a command"
            target="pnpm test"
            icon={SquareTerminal}
            status="running"
          />
        ),
      },
      {
        name: "Thinking",
        page: "conversation-thinking",
        node: <Thinking active>I look at who reads the cookie.</Thinking>,
      },
      {
        name: "Suggestions",
        page: "conversation-thinking",
        node: <Suggestions items={[{ key: "t", label: "Write the tests" }]} onPick={noop} />,
      },
    ],
  ],
  [
    "Charts and canvas",
    [
      {
        name: "LineChart",
        page: "charts-charts",
        fill: true,
        wide: true,
        node: <LineChart area ariaLabel="Per day" points={POINTS} series={SERIES} height={180} />,
      },
      {
        name: "BarChart",
        page: "charts-charts",
        fill: true,
        wide: true,
        node: <BarChart ariaLabel="Bars per day" points={POINTS} series={SERIES} height={180} />,
      },
      {
        name: "DonutChart",
        page: "charts-charts",
        fill: true,
        wide: true,
        node: (
          <DonutChart
            ariaLabel="By project"
            slices={[
              { label: "api", value: 12 },
              { label: "web", value: 7 },
              { label: "docs", value: 3 },
            ]}
          />
        ),
      },
      {
        name: "Sparkline",
        page: "charts-charts",
        node: <Sparkline values={[3, 5, 4, 8, 6, 9, 12]} label="Up" tone="success" />,
      },
      {
        name: "ActivityHeatmap",
        page: "charts-charts",
        fill: true,
        wide: true,
        node: (
          <ActivityHeatmap
            aria-label="Per day"
            days={Array.from({ length: 98 }, (_, index) => ({
              day: new Date(NOW - (97 - index) * DAY).toISOString().slice(0, 10),
              count: (index * 7) % 11,
            }))}
          />
        ),
      },
      {
        name: "GraphCanvas",
        page: "canvas-graphcanvas",
        wide: true,
        node: (
          <div className="h-56 w-full">
            <GraphCanvas
              compact
              label="Notes"
              onOpen={noop}
              nodes={["API", "Login", "Cache", "Deploy"].map((label) => ({
                id: label,
                label,
                tint: "violet" as const,
              }))}
              edges={["Login", "Cache", "Deploy"].map((target) => ({ source: "API", target }))}
            />
          </div>
        ),
      },
    ],
  ],
  [
    "Effects",
    [
      {
        name: "Aurora",
        page: "effects-effects",
        node: (
          <Aurora className="w-full rounded-xl border border-default p-6 text-center">
            <span className="text-title">A light behind</span>
          </Aurora>
        ),
      },
      {
        name: "SpotlightCard",
        page: "effects-effects",
        node: (
          <SpotlightCard href="#spot" className="w-full">
            <span className="text-heading">Follows the pointer</span>
          </SpotlightCard>
        ),
      },
      {
        name: "ShinyText",
        page: "effects-effects",
        node: (
          <span className="text-body">
            <ShinyText>Reading the code</ShinyText>
          </span>
        ),
      },
      {
        name: "NumberTicker",
        page: "effects-effects",
        node: (
          <span className="text-display tabular-nums">
            <NumberTicker value={1284} />
          </span>
        ),
      },
      {
        name: "DrawnCheck, PulseDot",
        page: "effects-effects",
        node: (
          <>
            <DrawnCheck label="Done" className="size-8 text-success-dot" />
            <PulseDot tone="working" />
          </>
        ),
      },
      {
        name: "WorkingEdge",
        page: "feedback-spinner",
        node: (
          <div className="relative w-full rounded-xl border border-default p-5 text-body">
            <WorkingEdge />
            At work
          </div>
        ),
      },
    ],
  ],
]

const COUNT = FAMILIES.reduce((sum, [, tiles]) => sum + tiles.length, 0)

const meta = preview.meta({
  title: "Start here/All components",
  tags: ["!autodocs"],
  parameters: {
    layout: "fullscreen",
    controls: { disable: true },
  },
})

/** The whole kit on one page. */
export const AllComponents = meta.story({
  render: function AllComponents() {
    const [query, setQuery] = useState("")
    const wanted = query.trim().toLowerCase()
    const shown = FAMILIES.map(
      ([family, tiles]) =>
        [family, tiles.filter(({ name }) => name.toLowerCase().includes(wanted))] as const,
    ).filter(([, tiles]) => tiles.length > 0)
    return (
      <div className="min-h-screen bg-canvas">
        <Aurora className="border-b border-subtle py-12">
          <div className="mx-auto flex max-w-6xl px-6 flex-wrap items-end justify-between gap-6">
            <div className="flex items-center gap-4">
              <BrandMark size="lg" />
              <div>
                <h1 className="text-display-lg">Daive UI</h1>
                <p className="text-body text-secondary">
                  {`${COUNT} previews, all live. A name leads to its page.`}
                </p>
              </div>
            </div>
            <div className="w-72 max-w-full">
              <SearchField
                aria-label="Find a component"
                placeholder="Find a component"
                value={query}
                onChange={setQuery}
              />
            </div>
          </div>
        </Aurora>
        <div className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-10">
          {shown.length === 0 ? (
            <EmptyState size="inline" title={`Nothing is called “${query}”`} />
          ) : null}
          {shown.map(([family, tiles]) => (
            <section key={family} className="flex flex-col gap-4">
              <h2 className="flex items-center gap-2 text-title">
                {family}
                <CountBadge count={tiles.length} label={`${tiles.length} in ${family}`} />
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {tiles.map(({ name, page, wide = false, fill = false, node }) => (
                  <li
                    key={name}
                    className={`flex min-w-0 flex-col rounded-2xl border border-default bg-raised shadow-xs ${wide ? "sm:col-span-2" : ""}`}
                  >
                    <div
                      className={`flex min-h-28 flex-1 flex-wrap items-center justify-center gap-3 p-5 [&>*]:max-w-full ${fill ? "[&>*]:w-full" : ""}`}
                    >
                      {node}
                    </div>
                    <a
                      href={`?path=/docs/${page}--docs`}
                      target="_top"
                      className="rounded-b-2xl border-t border-subtle px-5 py-2.5 text-small font-medium text-secondary transition-colors duration-fast hover:bg-hover hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                    >
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <Toaster />
      </div>
    )
  },
})

AllComponents.test("finds a component by its name", async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByRole("searchbox", { name: "Find a component" }), "slid")
  await expect(canvas.getByRole("link", { name: "Slider" })).toBeVisible()
  await expect(canvas.queryByRole("link", { name: "Checkbox" })).toBeNull()
})
