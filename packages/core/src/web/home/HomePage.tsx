import { useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Aurora,
  BrandMark,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
  Section,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { CoreMessages } from "../../shared/messages.ts"
import { coreClient } from "../client.ts"
import { useApp } from "../shell/app.ts"

export const waitingAtom = coreClient.query("ListWaiting", undefined)

/** What waits for me, as each plugin says. */
export const HomePage = () => {
  const t = useT(CoreMessages)
  const text = useText()
  const { names } = useApp()
  const { state, retry } = useLoadable(waitingAtom)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("waitingUnreadable")}
      onRetry={retry}
      isEmpty={(waiting) => waiting.length === 0}
      empty={<NothingWaits />}
    >
      {(waiting) => (
        <Page header={<PageHeader title={t("homeWaiting")} documentTitle={t("home")} />}>
          <div className="flex flex-col gap-8">
            {waiting.map(({ plugin, items }) => {
              const name = text(names.get(plugin) ?? { literal: plugin })
              return (
                <Section key={plugin} title={name} count={items.length}>
                  <List
                    aria-label={name}
                    items={items}
                    getKey={({ id }) => id}
                    renderRow={({ title, reason, href, at }) => (
                      <Row
                        href={href}
                        title={title}
                        meta={text(reason)}
                        trailing={<RelativeTime at={at} />}
                      />
                    )}
                  />
                </Section>
              )
            })}
          </div>
        </Page>
      )}
    </AsyncContent>
  )
}

const NothingWaits = () => {
  const t = useT(CoreMessages)
  return (
    <Aurora className="flex min-h-full flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <BrandMark size="lg" />
      <h1 className="text-display-lg">{t("nothingWaits")}</h1>
      <p className="text-body text-secondary">{t("nothingWaitsHint")}</p>
    </Aurora>
  )
}
