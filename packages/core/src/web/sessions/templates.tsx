import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { TemplateBox, useLoadable } from "@daive/sdk/web"
import { actionIconOf, Loadable, RelativeTime, StateMark } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { type Session, sessionHref, type ThreadEntry } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { TemplateMessages } from "../../shared/templateMessages.ts"
import { threadAtom, usePlaceOf } from "./client.ts"
import { useTitleOf } from "./SessionMenu.tsx"
import { SessionRequests } from "./SessionRequests.tsx"
import { changeIn, ToolInput } from "./ToolDetail.tsx"

type OfSession = TemplateGiven<{ readonly session: string }>

const readOf = ({
  session,
  entries,
}: {
  readonly session: Session | null
  readonly entries: ReadonlyArray<ThreadEntry> | null
}) => (session === null || entries === null ? null : { session, entries })

/** A session as it goes, and what says it in a frame. */
const useSession = ({ template, inputs: { session: id } }: OfSession) => {
  const t = useT(SessionsMessages)
  const text = useText()
  const titleOf = useTitleOf()
  const { state, value, retry } = useLoadable(threadAtom(id))
  const read = value === undefined ? null : readOf(value)
  return {
    title: read === null ? text(template.name) : titleOf(read.session),
    icon: actionIconOf(template.icon),
    href: sessionHref(id),
    state:
      state._tag === "Failed"
        ? Loadable.failed(
            state.error,
            read === null ? undefined : { value: read, at: state.previous?.at ?? 0 },
          )
        : read === null
          ? Loadable.loading
          : Loadable.ready(read),
    errorTitle: t("sessionUnreadable"),
    onRetry: retry,
  }
}

const lastSaid = (entries: ReadonlyArray<ThreadEntry>) =>
  entries.findLast((entry) => entry.kind === "claude" && entry.text !== "")

/** Where it is at, what it said last and what it asks: the rest is on its page. */
const LiveSession = (props: OfSession) => {
  const t = useT(TemplateMessages)
  const placeOf = usePlaceOf()
  return (
    <TemplateBox {...useSession(props)}>
      {({ session, entries }) => {
        const said = lastSaid(entries)
        return (
          <div className="flex flex-col gap-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-secondary">
              <StateMark state={session.state} />
              <span className="min-w-0 truncate">{session.item?.title ?? placeOf(session)}</span>
              <span className="ml-auto text-tertiary">
                <RelativeTime at={session.lastAt} />
              </span>
            </p>
            <SessionRequests session={session} />
            {said?.kind === "claude" ? (
              <Markdown source={said.text} variant="compact" streaming={said.writing} />
            ) : (
              <p className="text-body text-tertiary">{t("saidNothing")}</p>
            )}
          </div>
        )
      }}
    </TemplateBox>
  )
}

const Request = (props: OfSession) => {
  const t = useT(TemplateMessages)
  return (
    <TemplateBox
      {...useSession(props)}
      isEmpty={({ session }) => session.requests.length === 0}
      empty={t("asksNothing")}
    >
      {({ session }) => <SessionRequests session={session} />}
    </TemplateBox>
  )
}

/** Kept with each: a session that writes draws this again at every word. */
const changed = new WeakMap<ThreadEntry, ReturnType<typeof changeIn>>()
const changeOf = (entry: ThreadEntry) => {
  if (entry.kind !== "tool" || entry.status !== "done") return null
  const before = changed.get(entry)
  if (before !== undefined) return before
  const read = changeIn(entry)
  changed.set(entry, read)
  return read
}

/** What it wrote in the files, in the order it did. */
const Changes = (props: OfSession) => {
  const t = useT(TemplateMessages)
  const box = useSession(props)
  const changes = (entries: ReadonlyArray<ThreadEntry>) =>
    entries.flatMap((entry) => {
      const read = changeOf(entry)
      return read === null || entry.kind !== "tool" ? [] : [{ entry, whole: read === "whole" }]
    })
  return (
    <TemplateBox
      {...box}
      isEmpty={({ entries }) => changes(entries).length === 0}
      empty={t("noChange")}
    >
      {({ entries }) => {
        const all = changes(entries)
        const cut = all.filter(({ whole }) => !whole).length
        return (
          <div className="flex flex-col gap-4">
            <ol className="flex flex-col gap-4" aria-label={box.title}>
              {all
                .filter(({ whole }) => whole)
                .map(({ entry }) => (
                  <li key={entry.id}>
                    <ToolInput tool={entry.tool} input={entry.input} />
                  </li>
                ))}
            </ol>
            {cut === 0 ? null : (
              <p className="text-small text-tertiary">{t("changesUnread", { count: cut })}</p>
            )}
          </div>
        )
      }}
    </TemplateBox>
  )
}

export const sessionsTemplates = { session: LiveSession, request: Request, changes: Changes }
