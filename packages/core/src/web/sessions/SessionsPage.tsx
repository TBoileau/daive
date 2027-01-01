import { hasWords, useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
  SearchField,
  StateMark,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { LayoutGrid, MessagesSquare } from "lucide-react"
import { useState } from "react"
import { MULTIPLEX, type Session, sessionHref } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { sessionsAtom, shownOf, usePlaceOf } from "./client.ts"
import { NewSession } from "./NewSession.tsx"
import { SessionMenu, useTitleOf } from "./SessionMenu.tsx"

/** Every session with Claude, those that are open first. */
export const SessionsPage = () => {
  const t = useT(SessionsMessages)
  const { state, retry } = useLoadable(sessionsAtom)
  const [search, setSearch] = useState("")
  const titleOf = useTitleOf()
  const placeOf = usePlaceOf()
  return (
    <Page
      header={
        <PageHeader
          title={t("sessions")}
          documentTitle={t("sessions")}
          description={t("sessionsHint")}
          actions={
            <>
              <Button icon={LayoutGrid} href={MULTIPLEX}>
                {t("multiplex")}
              </Button>
              <NewSession variant="primary" />
            </>
          }
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("sessionsUnreadable")}
        onRetry={retry}
        isEmpty={(all) => shownOf(all).length === 0}
        empty={
          <EmptyState
            icon={MessagesSquare}
            title={t("noSession")}
            description={t("noSessionHint")}
            primary={<NewSession variant="primary" />}
          />
        }
      >
        {(all) => (
          <div className="flex flex-col gap-4">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder={t("search")}
              aria-label={t("search")}
            />
            <SessionRows
              sessions={shownOf(all).filter((one) =>
                hasWords([titleOf(one), placeOf(one) ?? "", one.item?.title ?? ""], search),
              )}
            />
          </div>
        )}
      </AsyncContent>
    </Page>
  )
}

/** Sessions in a list, grouped by whether they are open. */
export const SessionRows = ({ sessions }: { readonly sessions: ReadonlyArray<Session> }) => {
  const t = useT(SessionsMessages)
  const titleOf = useTitleOf()
  const placeOf = usePlaceOf()
  return sessions.length === 0 ? (
    <p className="text-body text-tertiary">{t("noneFound")}</p>
  ) : (
    <List
      aria-label={t("sessions")}
      items={sessions}
      getKey={({ id }) => id}
      grouped={({ open }) => t(open ? "opened" : "closed")}
      renderRow={(session) => (
        <Row
          href={sessionHref(session.id)}
          leading={<StateMark state={session.state} iconOnly />}
          title={titleOf(session)}
          meta={[
            session.origin === "dave" ? t("dave") : null,
            placeOf(session),
            session.item?.title,
          ].filter(Boolean)}
          trailing={<RelativeTime at={session.lastAt} />}
          controls={<SessionMenu session={session} size="sm" />}
        />
      )}
    />
  )
}
