import { FileProblems, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
  Section,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Pencil, Plus, Radio, Send, Trash2 } from "lucide-react"
import { useState } from "react"
import { CUSTOM } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { client, eventsAtom } from "./client.ts"
import { EmitEvent, type NamedEvent, WriteEvent } from "./EventDialogs.tsx"

type Asked =
  | { readonly what: "write"; readonly event: NamedEvent | null }
  | { readonly what: "emit" | "remove"; readonly event: NamedEvent }

/** What happened, the last first, and the events of my own. */
export const EventsPage = () => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(eventsAtom)
  const { run: remove } = useRun(client.mutation("RemoveEvent"))
  const [asked, setAsked] = useState<Asked | null>(null)
  const close = () => setAsked(null)
  return (
    <Page
      header={
        <PageHeader
          title={t("events")}
          documentTitle={t("events")}
          description={t("eventsHint")}
          actions={
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => setAsked({ what: "write", event: null })}
            >
              {t("newEvent")}
            </Button>
          }
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("eventsUnreadable")}
        onRetry={retry}
      >
        {({ events, types, custom, problems }) => (
          <div className="flex flex-col gap-10">
            <FileProblems problems={problems} />
            <Section title={t("myEvents")} count={custom.length} description={t("myEventsHint")}>
              {custom.length === 0 ? (
                <p className="text-body text-tertiary">{t("noCustomEvent")}</p>
              ) : (
                <List
                  aria-label={t("myEvents")}
                  items={custom}
                  getKey={({ name }) => name}
                  renderRow={(event) => (
                    <Row
                      onClick={() => setAsked({ what: "write", event })}
                      leading={<Radio aria-hidden className="size-4 text-tertiary" />}
                      title={event.title}
                      meta={[
                        <Type key="type" name={`${CUSTOM}.${event.name}`} />,
                        event.help,
                      ].filter(Boolean)}
                      controls={
                        <>
                          <Button
                            size="sm"
                            icon={Send}
                            onClick={() => setAsked({ what: "emit", event })}
                          >
                            {t("emit")}
                          </Button>
                          <IconButton
                            size="sm"
                            icon={Pencil}
                            label={t("editEvent", { name: event.title })}
                            onClick={() => setAsked({ what: "write", event })}
                          />
                          <IconButton
                            size="sm"
                            icon={Trash2}
                            label={t("removeTitle", { name: event.title })}
                            onClick={() => setAsked({ what: "remove", event })}
                          />
                        </>
                      }
                    />
                  )}
                />
              )}
            </Section>
            <Section title={t("happened")} count={events.length}>
              {events.length === 0 ? (
                <EmptyState icon={Radio} title={t("noEvent")} description={t("noEventHint")} />
              ) : (
                <List
                  aria-label={t("happened")}
                  items={events}
                  getKey={({ id }) => id}
                  renderRow={({ type, title, href, at }) => {
                    const known = types.find((one) => one.type === type)
                    return (
                      <Row
                        href={href}
                        title={title}
                        meta={[
                          known === undefined || text(known.title) === title
                            ? null
                            : text(known.title),
                          <Type key="type" name={type} />,
                        ].filter(Boolean)}
                        trailing={<RelativeTime at={at} />}
                      />
                    )
                  }}
                />
              )}
            </Section>
          </div>
        )}
      </AsyncContent>
      {asked?.what === "write" ? <WriteEvent event={asked.event} onClose={close} /> : null}
      {asked?.what === "emit" ? <EmitEvent event={asked.event} onClose={close} /> : null}
      <ConfirmDialog
        open={asked?.what === "remove"}
        onOpenChange={close}
        tone="danger"
        title={t("removeTitle", { name: asked?.event?.title ?? "" })}
        body={t("removeEventBody")}
        confirmLabel={t("remove")}
        onConfirm={async () => {
          if (asked?.what === "remove") await remove({ payload: { name: asked.event.name } })
        }}
      />
    </Page>
  )
}

const Type = ({ name }: { readonly name: string }) => (
  <span className="font-mono text-mono">{name}</span>
)
