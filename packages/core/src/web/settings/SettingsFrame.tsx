import { templatesAtom, useLoadable } from "@daive/sdk/web"
import { Banner, Page, PageHeader, PageMenu, type PageMenuPlace, StatusDot } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import {
  Blocks,
  Bot,
  FolderGit2,
  Gauge,
  MessagesSquare,
  Palette,
  Plug,
  Puzzle,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { type ReactNode, useId } from "react"
import { CoreMessages } from "../../shared/messages.ts"
import { TOOL_NAMES } from "../../shared/tools.ts"
import { actionsAtom } from "../automations/client.ts"
import { byId, pluginHref, pluginsAtom } from "../plugins/plugins.ts"
import { useApp } from "../shell/app.ts"

/** Daive's own pages of Settings; the plugins and the connectors come after them. */
const OWN = [
  { href: "/settings", label: "general", icon: Palette },
  { href: "/settings/claude", label: "claudeCode", icon: Sparkles },
  { href: "/settings/sessions", label: "sessions", icon: MessagesSquare },
  { href: "/settings/workspaces", label: "workspaces", icon: FolderGit2 },
  { href: "/settings/automations", label: "runSettings", icon: Bot },
  { href: "/settings/permissions", label: "agentPermissions", icon: ShieldCheck },
  { href: "/settings/templates", label: "templates", icon: Blocks },
  { href: "/settings/limits", label: "quotas", icon: Gauge },
] as const

const KINDS = [
  { kind: "plugin", title: "plugins", icon: Puzzle },
  { kind: "connector", title: "connectors", icon: Plug },
] as const

export interface SettingsFrameProps {
  readonly title: string
  readonly description?: ReactNode
  /** Before the title: the mark of a plugin. */
  readonly leading?: ReactNode
  /** The address of its entry in the menu. */
  readonly current: string
  /** Its own menu, and the place shown in it. */
  readonly places?: ReadonlyArray<PageMenuPlace> | undefined
  readonly place?: string | undefined
  readonly actions?: ReactNode
  readonly children: ReactNode
}

/** Every page of Settings: the menu of them all, and the one shown beside it. */
export const SettingsFrame = ({
  title,
  description,
  leading,
  current,
  places,
  place,
  actions,
  children,
}: SettingsFrameProps) => {
  const t = useT(CoreMessages)
  const text = useText()
  const { icons } = useApp()
  const { value } = useLoadable(pluginsAtom)
  const { value: offered } = useLoadable(actionsAtom)
  const { value: templates } = useLoadable(templatesAtom)
  const counts: Partial<Record<(typeof OWN)[number]["label"], number | undefined>> = {
    agentPermissions: offered === undefined ? undefined : offered.length + TOOL_NAMES.length,
    templates: templates?.length,
  }
  const heading = useId()
  const plugins = byId(value?.plugins ?? [])
  return (
    <Page
      header={
        <PageHeader
          title={t("settings")}
          documentTitle={`${title} · ${t("settings")}`}
          sticky={false}
        />
      }
    >
      {value == null || value.configProblem === null ? null : (
        <Banner tone="danger">{t("configUnreadable", { reason: value.configProblem })}</Banner>
      )}
      <PageMenu
        aria-label={t("settings")}
        placesLabel={title}
        current={current}
        place={place}
        groups={[
          {
            key: "own",
            items: OWN.map(({ href, label, icon }) => ({
              href,
              label: t(label),
              icon,
              places: href === current ? places : undefined,
              count: counts[label],
            })),
          },
          ...KINDS.map(({ kind, title: words, icon }) => ({
            key: kind,
            title: t(words),
            items: plugins
              .filter((one) => one.kind === kind)
              .map((one) => ({
                href: pluginHref(one),
                label: text(one.name),
                icon: icons.get(one.id) ?? icon,
                mark:
                  one.problem !== null ? (
                    <StatusDot size={6} tone="danger" label={t("pluginFailed")} />
                  ) : one.on ? undefined : (
                    <span className="text-caption text-tertiary">{t("pluginOff")}</span>
                  ),
              })),
          })).filter(({ items }) => items.length > 0),
        ]}
      >
        <section aria-labelledby={heading} className="flex max-w-3xl min-w-0 flex-col gap-6">
          <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="flex min-w-0 items-start gap-3">
              {leading}
              <div className="flex min-w-0 flex-col gap-1">
                <h2 id={heading} className="text-display-sm text-primary">
                  {title}
                </h2>
                {description === undefined ? null : (
                  <p className="max-w-prose text-body text-secondary">{description}</p>
                )}
              </div>
            </div>
            {actions}
          </header>
          {children}
        </section>
      </PageMenu>
    </Page>
  )
}
