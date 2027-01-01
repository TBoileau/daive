import type { NavCategory } from "@daive/sdk/contracts/ui"
import { usePath } from "@daive/sdk/web"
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
import { useEffect } from "react"
import { CoreMessages } from "../../shared/messages.ts"
import { changesAtom } from "../client.ts"
import type { AssembledApp } from "./app.ts"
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
export const Shell = ({ app }: { readonly app: AssembledApp }) => {
  const path = usePath()
  const route = routeAt(app.routes, path)
  useAppLinks()
  useAtomMount(changesAtom)
  // A page opens at its top.
  useEffect(() => document.querySelector("main")?.scrollTo(0, 0), [path])
  return (
    <>
      <AppShell
        location={path}
        layout={route?.page.layout}
        sidebar={({ rail }) => <Navigation app={app} path={path} rail={rail} />}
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
  const badges = useAtomValue(app.badges)
  return (
    <Sidebar
      current={entryAt(app.navigation, path)?.href ?? ""}
      rail={rail}
      header={
        <span className="flex h-8 items-center gap-2 text-heading">
          <BrandMark size="sm" />
          {rail ? null : "Daive"}
        </span>
      }
      groups={app.groups.map(({ category, entries }) => ({
        key: category ?? "top",
        title: category === null ? undefined : t(CATEGORY_TITLES[category]),
        items: entries.map(({ href, label, icon }) => {
          const badge = badges.get(href)
          return {
            key: href,
            label: text(label),
            icon,
            href,
            badge: badge && {
              ...badge,
              unreadable: badge.unreadable && text(badge.unreadable),
            },
          }
        }),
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
