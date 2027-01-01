import { FileProblems, runnablesAtom, useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  actionIconOf,
  Button,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { PanelsTopLeft, Plus } from "lucide-react"
import { TemplatesMessages } from "../shared/messages.ts"
import { PAGE_ICON, PAGES, pageHref } from "../shared/page.ts"
import { pagesAtom, templatesAtom } from "./client.ts"

export const PagesPage = () => {
  const t = useT(TemplatesMessages)
  const { state, retry } = useLoadable(pagesAtom)
  const { value: read } = useLoadable(templatesAtom)
  const { value: work } = useLoadable(runnablesAtom)
  const add = (
    <Button variant="primary" icon={Plus} href={`${PAGES}/new`}>
      {t("newPage")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("pages")}
          documentTitle={t("pages")}
          description={t("pagesHint")}
          actions={add}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("pagesUnreadable")}
        onRetry={retry}
        isEmpty={({ pages, problems }) => pages.length + problems.length === 0}
        empty={
          <EmptyState
            icon={PanelsTopLeft}
            title={t("noPage")}
            description={t("noPageHint")}
            primary={add}
          />
        }
      >
        {({ pages, problems }) => (
          <div className="flex flex-col gap-4">
            <FileProblems problems={problems} />
            <List
              aria-label={t("pages")}
              items={pages}
              getKey={({ id }) => id}
              renderRow={({ id, name, description, icon, template, script }) => {
                const Icon = actionIconOf(icon ?? PAGE_ICON)
                const shows = read?.templates.find((one) => one.id === template)
                const runs = work?.runnables.find(
                  (one) => one.kind === script.kind && one.id === script.id,
                )
                return (
                  <Row
                    href={pageHref(id)}
                    leading={<Icon aria-hidden className="size-4 text-tertiary" />}
                    title={name}
                    meta={[description, shows?.name ?? template, runs?.name ?? script.id].filter(
                      Boolean,
                    )}
                  />
                )
              }}
            />
          </div>
        )}
      </AsyncContent>
    </Page>
  )
}
