import { useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Radio } from "lucide-react"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { eventsAtom } from "./client.ts"

/** What happened in the plugins, the last first. */
export const EventsPage = () => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(eventsAtom)
  return (
    <Page
      header={
        <PageHeader title={t("events")} documentTitle={t("events")} description={t("eventsHint")} />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("eventsUnreadable")}
        onRetry={retry}
        isEmpty={({ events }) => events.length === 0}
        empty={<EmptyState icon={Radio} title={t("noEvent")} description={t("noEventHint")} />}
      >
        {({ events, types }) => (
          <List
            aria-label={t("events")}
            items={events}
            getKey={({ id }) => id}
            renderRow={({ type, title, href, at }) => {
              const known = types.find((one) => one.type === type)
              return (
                <Row
                  href={href}
                  title={title}
                  meta={[
                    known === undefined ? null : text(known.title),
                    <span key="type" className="font-mono text-mono">
                      {type}
                    </span>,
                  ]}
                  trailing={<RelativeTime at={at} />}
                />
              )
            }}
          />
        )}
      </AsyncContent>
    </Page>
  )
}
