import type { NavCategory } from "@daive/sdk/contracts/ui"
import { usePath, useSearch } from "@daive/sdk/web"
import { HOME_HREF } from "@daive/sdk/work"
import {
  AppShell,
  BrandMark,
  ErrorBoundary,
  PageNotFound,
  Sidebar,
  useDocumentTitle,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useAtomMount, useAtomValue } from "@effect/atom-react"
import { useEffect, useState } from "react"
import { CoreMessages } from "../../shared/messages.ts"
import { changesAtom } from "../client.ts"
import { LimitsButton } from "../quotas/Limits.tsx"
import { DavePanel } from "../sessions/DavePanel.tsx"
import { DaveButton, SessionsButton } from "../sessions/RailButtons.tsx"
import { coreValuesAtom } from "../settings/settings.ts"
import { applyTheme } from "../settings/theme.ts"
import { useCurrentSpace } from "../spaces/client.ts"
import { SpaceButtons } from "../spaces/SpaceButtons.tsx"
import { SpaceNavigation } from "../spaces/SpaceNavigation.tsx"
import { type AssembledApp, useApp } from "./app.ts"
import { FootMenu } from "./FootMenu.tsx"
import { entryAt, type Route, routeAt } from "./routes.ts"
import { useAppLinks } from "./useAppLinks.ts"

const CATEGORY_TITLES = {
  claude: "navClaude",
  automations: "navAutomations",
  work: "navWork",
  knowledge: "navKnowledge",
  interfaces: "navInterfaces",
  tooling: "navTooling",
  contributing: "navContributing",
} as const satisfies Record<NavCategory, string>

/** The frame of every page: the navigation, and the page declared at the address shown. */
export const Shell = () => {
  const app = useApp()
  const t = useT(CoreMessages)
  const asked = usePath()
  const [withDave, setWithDave] = useState(false)
  const chosen = useAtomValue(coreValuesAtom)
  // Daive opens on the page I chose for it; on the home page when that one is gone.
  const opens = chosen?.home ?? HOME_HREF
  const start = routeAt(app.routes, opens) === undefined ? HOME_HREF : opens
  const path = asked === "/" ? start : asked
  const route = routeAt(app.routes, path)
  useAppLinks()
  useAtomMount(changesAtom)
  useEffect(() => {
    if (chosen !== null) applyTheme(chosen.theme)
  }, [chosen])
  // A page opens at its top.
  useEffect(() => document.querySelector("main")?.scrollTo(0, 0), [path])
  return (
    <>
      <AppShell
        location={path}
        layout={route?.page.layout}
        sidebar={({ rail }) => <Navigation app={app} path={path} rail={rail} />}
        aside={{
          label: t("aside"),
          top: (
            <>
              <DaveButton open={withDave} onToggle={() => setWithDave((open) => !open)} />
              <SpaceButtons />
            </>
          ),
          foot: (
            <>
              <SessionsButton />
              <LimitsButton />
            </>
          ),
        }}
        panel={withDave ? <DavePanel onClose={() => setWithDave(false)} /> : null}
        panelLabel={t("dave")}
        panelOpen={withDave}
        onPanelOpenChange={setWithDave}
        footer={
          app.footer.length === 0
            ? undefined
            : app.footer.map((Control, index) => <Control key={index} />)
        }
      >
        {route === undefined ? (
          <NotFound />
        ) : (
          <ErrorBoundary key={route.page.frame ?? path} resetKeys={[path]}>
            <Shown route={route} params={route.params} />
          </ErrorBoundary>
        )}
      </AppShell>
      {[...app.overlays, ...app.backgrounds].map((Part, index) => (
        <ErrorBoundary key={index} fallback={() => null}>
          <Part />
        </ErrorBoundary>
      ))}
    </>
  )
}

const Navigation = ({
  app,
  path,
  rail,
}: {
  readonly app: AssembledApp
  readonly path: string
  readonly rail: boolean
}) => {
  const t = useT(CoreMessages)
  const text = useText()
  const view = useSearch().get("view")
  const groups = useAtomValue(app.navigation)
  const { space, leave } = useCurrentSpace(path)
  const footer = <FootMenu rail={rail} path={path} />
  if (space !== undefined) {
    return (
      <SpaceNavigation
        {...{ space, path, view, rail, footer }}
        ofDaive={groups.flatMap(({ entries }) => entries)}
        onLeave={leave}
      />
    )
  }
  return (
    <Sidebar
      current={
        entryAt(
          groups.flatMap(({ entries }) => entries),
          path,
          view,
        )?.href ?? ""
      }
      rail={rail}
      header={
        <span className="flex h-8 items-center gap-2 text-heading">
          <BrandMark size="sm" />
          {rail ? null : "Daive"}
        </span>
      }
      footer={footer}
      groups={groups.map(({ key, title, entries }) => ({
        key,
        title:
          title === null
            ? undefined
            : typeof title === "string"
              ? t(CATEGORY_TITLES[title])
              : text(title),
        items: entries.map(({ href, label, icon, badge }) => ({
          key: href,
          label: text(label),
          icon,
          href,
          badge: badge && { ...badge, unreadable: badge.unreadable && text(badge.unreadable) },
        })),
      }))}
    />
  )
}

const Shown = ({
  route: { page },
  params,
}: {
  readonly route: Route
  readonly params: Readonly<Record<string, string>>
}) => {
  useDocumentTitle(useText()(page.title))
  return <page.component params={params} />
}

const NotFound = () => {
  const t = useT(CoreMessages)
  return (
    <PageNotFound
      title={t("pageNotFound")}
      description={t("pageNotFoundHint")}
      back={{ label: t("backHome"), href: "/" }}
    />
  )
}
