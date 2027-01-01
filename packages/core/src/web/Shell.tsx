import type { PageContract } from "@daive/sdk/contracts/ui"
import { AppShell, BrandMark, PageNotFound, Sidebar, useDocumentTitle } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { coreContribution } from "./contribution.ts"
import { CoreMessages } from "./messages.ts"

const { pages, navigation } = coreContribution

/** The frame of every page: the navigation, and the page declared at `path`. */
export const Shell = ({ path }: { readonly path: string }) => {
  const text = useText()
  const page = pages.find((one) => one.path === path)
  return (
    <AppShell
      location={path}
      sidebar={({ rail }) => (
        <Sidebar
          current={path}
          rail={rail}
          header={
            <span className="flex h-8 items-center gap-2 text-heading">
              <BrandMark size="sm" />
              {rail ? null : "Daive"}
            </span>
          }
          groups={[
            {
              key: "core",
              items: navigation.map((entry) => ({
                key: entry.path,
                label: text(entry.label),
                icon: entry.icon,
                href: entry.path,
              })),
            },
          ]}
        />
      )}
    >
      {page === undefined ? <NotFound /> : <Shown page={page} />}
    </AppShell>
  )
}

const Shown = ({ page }: { readonly page: PageContract }) => {
  useDocumentTitle(useText()(page.title))
  return <page.component params={{}} />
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
