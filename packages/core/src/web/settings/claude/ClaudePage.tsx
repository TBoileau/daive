import type { PageProps } from "@daive/sdk/contracts/ui"
import { oneOf, useFilters, useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  CopyButton,
  EmptyState,
  ListSkeleton,
  MiddleTruncate,
  SearchField,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import {
  Braces,
  Brain,
  FileBraces,
  type LucideIcon,
  MessagesSquare,
  Search,
  ShieldCheck,
  SquareTerminal,
  Variable,
  Webhook,
  Wrench,
} from "lucide-react"
import type { ClaudeSettingsView } from "../../../shared/claudeSettings.ts"
import { SettingsFrame } from "../SettingsFrame.tsx"
import { matchesSearch, otherKeysOf, SECTIONS, SETTINGS, type SectionId } from "./claudeCatalog.ts"
import { hookCount } from "./claudeHooks.ts"
import { permissionsOf } from "./claudeSettings.ts"
import { EnvSection } from "./EnvSection.tsx"
import { HooksSection } from "./HooksSection.tsx"
import { JsonSection } from "./JsonSection.tsx"
import { useClaudeLabels } from "./labels.ts"
import { ClaudeMessages } from "./messages.ts"
import { OtherKeysSection } from "./OtherKeysSection.tsx"
import { PermissionsSection } from "./PermissionsSection.tsx"
import { SettingGroup, SettingGroups } from "./SettingGroups.tsx"
import { claudeSettingsAtom, type Saved } from "./useClaudeSave.ts"

const PAGE = "/settings/claude"
const hrefOf = (section: SectionId) => `${PAGE}/${section}`

const SECTION_ICONS: Readonly<Record<SectionId, LucideIcon>> = {
  model: Brain,
  permissions: ShieldCheck,
  hooks: Webhook,
  env: Variable,
  interface: SquareTerminal,
  conversation: MessagesSquare,
  tools: Wrench,
  other: Braces,
  json: FileBraces,
}

/** How many rules, hooks, variables or keys a section holds. */
const countOf = (section: SectionId, { document, hidden }: Saved): number | undefined => {
  switch (section) {
    case "permissions": {
      const { allow, ask, deny } = permissionsOf(document)
      return allow.length + ask.length + deny.length
    }
    case "hooks":
      return hookCount(document)
    case "env": {
      const { env } = document
      const shown = typeof env === "object" && env !== null && !Array.isArray(env)
      return (shown ? Object.keys(env).length : 0) + hidden.length
    }
    case "other":
      return otherKeysOf(document).length
    default:
      return undefined
  }
}

const MISSING: Saved = { document: {}, hidden: [] }

/** What the sections change; `null` for a file that cannot be read, which nothing here changes. */
const savedOf = ({ state }: ClaudeSettingsView): Saved | null => {
  switch (state._tag) {
    case "Broken":
      return null
    case "Missing":
      return MISSING
    case "Present":
      return state
  }
}

/**
 * Claude Code's own settings on this computer, in sections. A row saves at once, the variables and
 * the JSON with their bar.
 */
export const ClaudePage = ({ params }: PageProps) => {
  const t = useT(ClaudeMessages)
  const section = oneOf(SECTIONS, params.section ?? null, "model")
  const [{ search }, filter] = useFilters((query) => ({ search: query.get("search") ?? "" }))
  const { state, value, retry } = useLoadable(claudeSettingsAtom)
  const saved = value === undefined ? null : savedOf(value)
  const broken = value !== undefined && saved === null
  return (
    <SettingsFrame
      title={t("title")}
      description={t("intro")}
      current={PAGE}
      place={search === "" ? hrefOf(section) : undefined}
      places={
        broken
          ? undefined
          : SECTIONS.map((one) => ({
              href: hrefOf(one),
              label: t(`sec_${one}`),
              icon: SECTION_ICONS[one],
              count: saved === null ? undefined : countOf(one, saved),
            }))
      }
      actions={
        broken ? undefined : (
          <SearchField
            size="sm"
            placeholder={t("search")}
            value={search}
            onChange={(words) => filter({ search: words })}
            className="w-64"
          />
        )
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton rows={6} />}
        errorTitle={t("readFailed")}
        onRetry={retry}
      >
        {(view) => (
          <>
            <SettingsFile view={view} />
            {saved === null ? null : search.trim() === "" ? (
              <SectionView key={section} section={section} saved={saved} />
            ) : (
              <Found saved={saved} search={search} />
            )}
          </>
        )}
      </AsyncContent>
    </SettingsFrame>
  )
}

/** Where the settings are, and what is wrong with the file. */
const SettingsFile = ({ view: { path, state } }: { readonly view: ClaudeSettingsView }) => {
  const t = useT(ClaudeMessages)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-0 items-center gap-2 text-small text-secondary">
        <span className="shrink-0">{t("file")}</span>
        <MiddleTruncate text={path} segments={2} className="font-mono text-mono-sm text-primary" />
        <CopyButton value={path} />
      </div>
      {state._tag === "Missing" ? (
        <p className="text-small text-tertiary">{t("missing")}</p>
      ) : state._tag === "Broken" ? (
        <Banner tone="danger">
          {state.line === null ? t("broken") : t("brokenAt", { line: state.line })}
        </Banner>
      ) : null}
    </div>
  )
}

const SectionView = ({
  section,
  saved,
}: {
  readonly section: SectionId
  readonly saved: Saved
}) => {
  const t = useT(ClaudeMessages)
  return (
    <section aria-labelledby="claude-section" className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h3 id="claude-section" className="text-title font-semibold text-primary">
          {t(`sec_${section}`)}
        </h3>
        <p className="max-w-prose text-body text-secondary">{t(`sec_${section}Intro`)}</p>
      </header>
      {section === "permissions" ? (
        <PermissionsSection saved={saved} />
      ) : section === "hooks" ? (
        <HooksSection saved={saved} />
      ) : section === "env" ? (
        <EnvSection saved={saved} />
      ) : section === "other" ? (
        <OtherKeysSection saved={saved} jsonHref={hrefOf("json")} />
      ) : section === "json" ? (
        <JsonSection saved={saved} />
      ) : (
        <SettingGroups saved={saved} settings={SETTINGS.filter((one) => one.section === section)} />
      )}
    </section>
  )
}

/** Every setting whose title, help or key holds the words, by section. */
const Found = ({ saved, search }: { readonly saved: Saved; readonly search: string }) => {
  const t = useT(ClaudeMessages)
  const labels = useClaudeLabels()
  const found = SETTINGS.filter((setting) =>
    matchesSearch(search, labels.title(setting), labels.help(setting), setting.path.join(".")),
  )
  if (found.length === 0) {
    return (
      <EmptyState
        framed
        size="section"
        icon={Search}
        description={t("searchNone", { query: search })}
      />
    )
  }
  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="text-small text-secondary">
        {t("searchResults", { n: found.length })}
      </p>
      {SECTIONS.map((section) => (
        <SettingGroup
          key={section}
          saved={saved}
          title={t(`sec_${section}`)}
          settings={found.filter((setting) => setting.section === section)}
        />
      ))}
    </div>
  )
}
