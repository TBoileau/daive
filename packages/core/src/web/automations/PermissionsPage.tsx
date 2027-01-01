import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Badge,
  Button,
  Card,
  EmptyState,
  type InlineStatusState,
  ListSkeleton,
  PreferenceCard,
  PreferenceRow,
  SearchField,
  Section,
  SegmentedControl,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import {
  ArrowRight,
  Ban,
  Bot,
  CalendarClock,
  Check,
  ChevronRight,
  FileText,
  Globe,
  Hand,
  ListTodo,
  type LucideIcon,
  MessageCircle,
  Plug,
  Puzzle,
  SearchX,
  Sparkles,
  Terminal,
} from "lucide-react"
import { useId, useState } from "react"
import { automations } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { Permission } from "../../shared/permission.ts"
import type { ToolRules } from "../../shared/toolRules.ts"
import { type ToolGroup, ToolMessages } from "../../shared/tools.ts"
import { RulesEditor } from "../settings/claude/RulesEditor.tsx"
import { SettingRows, WithSettings } from "../settings/SettingRows.tsx"
import { SettingsFrame } from "../settings/SettingsFrame.tsx"
import { useApp } from "../shell/app.ts"
import { actionsAtom, client, toolRulesAtom } from "./client.ts"
import {
  commonOf,
  filtered,
  groupsOf,
  type PermissionEntry,
  type PermissionGroup,
  placesOf,
  preciseOf,
} from "./permissionEntries.ts"

const TOOL_ICONS: Readonly<Record<ToolGroup, LucideIcon>> = {
  files: FileText,
  commands: Terminal,
  web: Globe,
  delegation: Bot,
  organization: ListTodo,
  later: CalendarClock,
  me: MessageCircle,
  servers: Plug,
  claude: Sparkles,
}

/** Shown folded: what an agent is rarely given. */
const FOLDED: ReadonlySet<string> = new Set<ToolGroup>([
  "delegation",
  "organization",
  "later",
  "me",
  "servers",
  "claude",
])

const PERMISSIONS = [
  { value: "allow", label: "allowed", icon: Check },
  { value: "ask", label: "asked", icon: Hand },
  { value: "deny", label: "denied", icon: Ban },
] as const

/** All that agents and scripts may do, and whether they ask me. */
export const PermissionsPage = () => {
  const t = useT(AutomationsMessages)
  const actions = useLoadable(actionsAtom)
  const rules = useLoadable(toolRulesAtom)
  return (
    <SettingsFrame
      title={t("permissions")}
      description={t("permissionsHint")}
      current="/settings/permissions"
    >
      <WithSettings plugin={automations.id}>
        {(read) => (
          <SettingRows
            plugin={automations.id}
            read={read}
            shown={({ group }) => group === undefined}
          />
        )}
      </WithSettings>
      <AsyncContent
        state={actions.state}
        skeleton={<ListSkeleton />}
        errorTitle={t("permissionsUnreadable")}
        onRetry={actions.retry}
      >
        {(offered) => (
          <AsyncContent
            state={rules.state}
            skeleton={<ListSkeleton />}
            errorTitle={t("permissionsUnreadable")}
            onRetry={rules.retry}
          >
            {(lists) => (
              <>
                <Everything groups={groupsOf(offered, lists)} />
                <PreciseRules rules={preciseOf(lists)} />
              </>
            )}
          </AsyncContent>
        )}
      </AsyncContent>
      <PreferenceCard>
        <PreferenceRow
          title={t("ownSessions")}
          description={t("ownSessionsHint")}
          control={
            <Button href="/settings/claude/permissions" iconEnd={ArrowRight}>
              {t("openOwnRules")}
            </Button>
          }
        />
      </PreferenceCard>
    </SettingsFrame>
  )
}

const Everything = ({ groups }: { readonly groups: ReadonlyArray<PermissionGroup> }) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const [search, setSearch] = useState("")
  const [permission, setPermission] = useState<Permission | "all">("all")
  const all = groups.flatMap(({ entries }) => entries)
  const shown = filtered(groups, search, permission, text)
  const looking = search.trim() !== "" || permission !== "all"
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          className="min-w-52 flex-1"
          placeholder={t("searchPermissions")}
          value={search}
          onChange={setSearch}
        />
        <SegmentedControl
          aria-label={t("permissions")}
          value={permission}
          onChange={setPermission}
          options={[
            { value: "all", label: t("everyPermission"), count: all.length },
            ...PERMISSIONS.map(({ value, label }) => ({
              value,
              label: t(label),
              count: all.filter((one) => one.permission === value).length,
            })),
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <EmptyState
          size="section"
          icon={SearchX}
          title={t("noPermission")}
          description={t("noPermissionHint")}
        />
      ) : (
        shown.map((group) => <Group key={`${group.kind}:${group.key}`} {...{ group, looking }} />)
      )}
    </div>
  )
}

/** What one plugin offers, or the tools for one thing: all at once, or one by one. */
const Group = ({
  group: { kind, key, entries },
  looking,
}: {
  readonly group: PermissionGroup
  /** What is searched is never folded. */
  readonly looking: boolean
}) => {
  const t = useT(AutomationsMessages)
  const tools = useT(ToolMessages)
  const text = useText()
  const { icons, names } = useApp()
  const id = useId()
  const act = useRun(client.mutation("SetPermission"))
  const place = useRun(client.mutation("PlaceToolRules"))
  const [open, setOpen] = useState(kind === "actions" || !FOLDED.has(key))
  const isOpen = open || looking
  // The key of a group of tools is one of `TOOL_GROUPS`.
  const title =
    kind === "tools" ? tools(key as ToolGroup) : text(names.get(key) ?? { literal: key })
  const Icon = kind === "tools" ? TOOL_ICONS[key as ToolGroup] : (icons.get(key) ?? Puzzle)
  const set = async (ids: ReadonlyArray<string>, permission: Permission) => {
    if (kind === "actions") return void act.run({ payload: { actions: ids, permission } })
    for (const payload of placesOf(ids, permission)) await place.run({ payload })
  }
  return (
    <Card
      padding="none"
      header={
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={id}
            onClick={() => setOpen(!isOpen)}
            className="flex min-w-0 flex-1 basis-48 items-center gap-2 rounded-md text-left text-body font-semibold text-primary focus-visible:outline-2 focus-visible:outline-focus"
          >
            <ChevronRight
              aria-hidden
              className={`size-4 shrink-0 text-tertiary transition-transform duration-base ${isOpen ? "rotate-90" : ""}`}
            />
            <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
            <span className="truncate">{title}</span>
            <span className="text-small font-normal text-tertiary tabular-nums">
              {entries.length}
            </span>
          </button>
          <PermissionControl
            label={t("allOf", { group: title })}
            value={commonOf(entries)}
            onChange={(permission) =>
              void set(
                entries.map((entry) => entry.id),
                permission,
              )
            }
          />
        </div>
      }
    >
      {isOpen ? (
        <ul id={id} className="divide-y divide-subtle">
          {entries.map((entry) => (
            <Entry
              key={entry.id}
              entry={entry}
              onChange={(permission) => void set([entry.id], permission)}
            />
          ))}
        </ul>
      ) : null}
    </Card>
  )
}

const Entry = ({
  entry: { id, title, permission, writes },
  onChange,
}: {
  readonly entry: PermissionEntry
  readonly onChange: (permission: Permission) => void
}) => {
  const t = useT(AutomationsMessages)
  const label = useText()(title)
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2.5 pr-4 pl-10">
      <div className="flex min-w-0 flex-1 basis-56 flex-col">
        <span className="flex flex-wrap items-center gap-2 text-body text-primary">
          {label}
          {writes ? (
            <Badge tone="warning" variant="soft">
              {t("writes")}
            </Badge>
          ) : null}
        </span>
        <span className="truncate font-mono text-mono-sm text-tertiary">{id}</span>
      </div>
      <PermissionControl label={label} value={permission} onChange={onChange} />
    </li>
  )
}

const PermissionControl = ({
  label,
  value,
  onChange,
}: {
  readonly label: string
  /** `null`: not the same for all. */
  readonly value: Permission | null
  readonly onChange: (permission: Permission) => void
}) => {
  const t = useT(AutomationsMessages)
  return (
    <SegmentedControl<Permission | "">
      size="sm"
      aria-label={label}
      value={value ?? ""}
      onChange={(next) => {
        if (next !== "") onChange(next)
      }}
      options={PERMISSIONS.map((one) => ({ ...one, label: t(one.label) }))}
    />
  )
}

const PreciseRules = ({ rules }: { readonly rules: ToolRules }) => {
  const t = useT(AutomationsMessages)
  const { run } = useRun(client.mutation("PlaceToolRules"))
  const [state, setState] = useState<InlineStatusState>("idle")
  const place = async (rule: string, list: Permission | null) => {
    setState("saving")
    const done = (await run({ payload: { rules: [rule], list } })) !== null
    setState(done ? "saved" : "idle")
    return done
  }
  return (
    <Section title={t("rules")} description={t("rulesHint")}>
      <RulesEditor
        lists={rules}
        state={state}
        onAdd={place}
        onMove={(rule, _, to) => place(rule, to)}
        onRemove={async (rule, list) =>
          (await place(rule, null)) ? () => void place(rule, list) : null
        }
      />
    </Section>
  )
}
