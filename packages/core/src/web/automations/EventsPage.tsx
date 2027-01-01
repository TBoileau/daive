import { FieldChips, FileProblems, hasWords, useFilters, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  ConfirmDialog,
  EmptyState,
  FilterButton,
  IconButton,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
  SearchField,
  Section,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import type { LucideIcon } from "@daive/ui/types"
import { Pencil, Plus, Radio, SearchX, Send, Trash2 } from "lucide-react"
import { useState } from "react"
import { CUSTOM, type EventType } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { useApp } from "../shell/app.ts"
import { client, eventsAtom, hooksAtom } from "./client.ts"
import { EmitEvent, type NamedEvent, WriteEvent } from "./EventDialogs.tsx"

type Asked =
  | { readonly what: "write"; readonly event: NamedEvent | null }
  | { readonly what: "emit" | "remove"; readonly event: NamedEvent }

/** The filter of what happened: no plugin is called that. */
const HAPPENED = "+happened"
const NONE: ReadonlyArray<never> = []
const sourceOf = (type: string) => type.slice(0, type.indexOf("."))
const shownIn = (query: URLSearchParams) => ({
  search: query.get("search") ?? "",
  from: query.get("from") ?? "",
})

/** What can happen, by who says it, and what did, the last first. */
export const EventsPage = () => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(eventsAtom)
  const { run: remove } = useRun(client.mutation("RemoveEvent"))
  const { value: read } = useLoadable(eventsAtom)
  const { value: hooked } = useLoadable(hooksAtom)
  const { names, icons } = useApp()
  const [{ search, from }, filter] = useFilters(shownIn)
  const [asked, setAsked] = useState<Asked | null>(null)
  const close = () => setAsked(null)
  const types = read?.types ?? NONE
  const sources = [
    { id: CUSTOM, name: t("myEvents"), icon: Radio },
    ...[...new Set(types.map(({ type }) => sourceOf(type)))]
      .filter((id) => id !== CUSTOM)
      .map((id) => ({
        id,
        name: text(names.get(id) ?? { literal: id }),
        icon: icons.get(id) ?? Radio,
      })),
  ].map((one) => ({ ...one, types: types.filter(({ type }) => sourceOf(type) === one.id) }))
  const filters = [
    { value: "", label: t("everyEvent"), count: types.length },
    ...sources.map(({ id, name, types }) => ({ value: id, label: name, count: types.length })),
    { value: HAPPENED, label: t("happened"), count: read?.events.length ?? 0 },
  ]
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
          toolbar={
            <>
              <SearchField
                pageSearch
                className="w-64!"
                value={search}
                onChange={(words) => filter({ search: words })}
                placeholder={t("searchEvents")}
              />
              {filters.map(({ value, ...one }) => (
                <FilterButton
                  key={value}
                  {...one}
                  active={value === from}
                  onClick={() => filter({ from: value })}
                />
              ))}
            </>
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
        {({ events, custom, problems }) => {
          const happened = events.filter(({ type, title }) => hasWords([type, title], search))
          const shown = sources
            .filter(({ id }) => from === "" || id === from)
            .map((source) => ({
              ...source,
              types: source.types.filter(({ type, title, fields }) =>
                hasWords(
                  [type, text(title), source.name, ...fields.map(({ label }) => text(label))],
                  search,
                ),
              ),
            }))
            // Mine show even empty: this is where I make one.
            .filter(({ id, types }) => types.length > 0 || (id === CUSTOM && search === ""))
          const withHappened =
            (from === "" || from === HAPPENED) && (search === "" || happened.length > 0)
          return (
            <div className="flex flex-col gap-10">
              <FileProblems problems={problems} />
              {shown.length === 0 && !withHappened ? (
                <EmptyState
                  size="section"
                  icon={SearchX}
                  title={t("noEventMatch")}
                  description={t("noEventMatchHint")}
                />
              ) : null}
              {shown.map(({ id, name, icon, types }) => (
                <Section
                  key={id}
                  title={name}
                  count={types.length}
                  {...(id === CUSTOM ? { description: t("myEventsHint") } : {})}
                >
                  {types.length === 0 ? (
                    <p className="text-body text-tertiary">{t("noCustomEvent")}</p>
                  ) : (
                    <List
                      aria-label={name}
                      items={types}
                      getKey={({ type }) => type}
                      renderRow={(type) => (
                        <Kind
                          type={type}
                          icon={icon}
                          own={custom.find((one) => `${CUSTOM}.${one.name}` === type.type)}
                          hooks={
                            (hooked?.hooks ?? []).filter((one) => one.event === type.type).length
                          }
                          times={events.filter((one) => one.type === type.type).length}
                          onAsk={setAsked}
                        />
                      )}
                    />
                  )}
                </Section>
              ))}
              {withHappened ? (
                <Section title={t("happened")} count={happened.length}>
                  {happened.length === 0 ? (
                    <EmptyState icon={Radio} title={t("noEvent")} description={t("noEventHint")} />
                  ) : (
                    <List
                      aria-label={t("happened")}
                      items={happened}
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
              ) : null}
            </div>
          )
        }}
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

/** A kind of event: what it says, and what it starts. */
const Kind = ({
  type: { type, title, fields },
  icon: Icon,
  own,
  hooks,
  times,
  onAsk,
}: {
  readonly type: EventType
  readonly icon: LucideIcon
  /** When it is one of mine. */
  readonly own: NamedEvent | undefined
  readonly hooks: number
  readonly times: number
  readonly onAsk: (asked: Asked) => void
}) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  return (
    <Row
      onClick={own === undefined ? undefined : () => onAsk({ what: "write", event: own })}
      leading={<Icon aria-hidden className="size-4 text-tertiary" />}
      title={text(title)}
      meta={[<Type key="type" name={type} />, own?.help].filter(Boolean)}
      details={
        <FieldChips fields={fields.map(({ label, type }) => ({ name: text(label), type }))} />
      }
      trailing={
        [
          hooks === 0 ? null : t("startsHooks", { count: hooks }),
          times === 0 ? null : t("happenedTimes", { count: times }),
        ]
          .filter(Boolean)
          .join(" · ") || undefined
      }
      controls={
        own === undefined ? undefined : (
          <>
            <Button size="sm" icon={Send} onClick={() => onAsk({ what: "emit", event: own })}>
              {t("emit")}
            </Button>
            <IconButton
              size="sm"
              icon={Pencil}
              label={t("editEvent", { name: own.title })}
              onClick={() => onAsk({ what: "write", event: own })}
            />
            <IconButton
              size="sm"
              icon={Trash2}
              label={t("removeTitle", { name: own.title })}
              onClick={() => onAsk({ what: "remove", event: own })}
            />
          </>
        )
      }
    />
  )
}

const Type = ({ name }: { readonly name: string }) => (
  <span className="font-mono text-mono">{name}</span>
)
