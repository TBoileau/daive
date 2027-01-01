import { useLoadable, useRun } from "@daive/sdk/web"
import { AsyncContent, EmptyState, ListSkeleton, SessionTile, Wall } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { LayoutGrid } from "lucide-react"
import { useState } from "react"
import { type Session, sessionHref } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { client, openOf, sessionsAtom, usePlaceOf } from "./client.ts"
import { NewSession } from "./NewSession.tsx"
import { SessionConversation } from "./SessionConversation.tsx"
import { SessionMenu, useTitleOf } from "./SessionMenu.tsx"

/** Every open session at once, each one live, in the order I give them. */
export const MultiplexPage = () => {
  const t = useT(SessionsMessages)
  const { state, value, retry } = useLoadable(sessionsAtom)
  const open = openOf(value ?? [])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-subtle px-4">
        <h1 className="text-heading text-primary">{t("multiplex")}</h1>
        <span className="min-w-0 truncate text-small text-tertiary">
          {t("countOpen", { count: open.length })}
        </span>
        <span className="ml-auto">
          <NewSession variant="primary" size="sm" />
        </span>
      </header>
      <div className="min-h-0 flex-1 p-3">
        <AsyncContent
          state={state}
          skeleton={<ListSkeleton />}
          errorTitle={t("sessionsUnreadable")}
          onRetry={retry}
          isEmpty={(all) => openOf(all).length === 0}
          empty={
            <EmptyState
              size="hero"
              icon={LayoutGrid}
              title={t("nothingOpen")}
              description={t("nothingOpenHint")}
              primary={<NewSession variant="primary" />}
            />
          }
        >
          {(all) => <Sessions open={openOf(all)} />}
        </AsyncContent>
      </div>
    </div>
  )
}

const Sessions = ({ open }: { readonly open: ReadonlyArray<Session> }) => {
  const t = useT(SessionsMessages)
  const titleOf = useTitleOf()
  const placeOf = usePlaceOf()
  const { run: order } = useRun(client.mutation("OrderSessions"))
  const [expanded, setExpanded] = useState<string | null>(null)
  return (
    <Wall
      aria-label={t("multiplex")}
      tiles={open}
      getKey={({ id }) => id}
      nameOf={titleOf}
      // One that was closed meanwhile leaves the wall to the others.
      expanded={open.some(({ id }) => id === expanded) ? expanded : null}
      onReorder={(ids) => void order({ payload: { ids } })}
      renderTile={(session, { grip }) => (
        <SessionTile
          title={titleOf(session)}
          href={sessionHref(session.id)}
          state={session.state}
          place={placeOf(session)}
          grip={grip}
          actions={<SessionMenu session={session} size="xs" />}
          expanded={expanded === session.id}
          onExpandedChange={(next) => setExpanded(next ? session.id : null)}
        >
          <SessionConversation id={session.id} />
        </SessionTile>
      )}
    />
  )
}
