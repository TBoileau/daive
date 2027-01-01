import { useLoadable, usePath, useRun } from "@daive/sdk/web"
import {
  asksMe,
  Button,
  Popover,
  RailButton,
  RelativeTime,
  SessionList,
  StateMark,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { LayoutGrid, MessagesSquare, Sparkles } from "lucide-react"
import { useState } from "react"
import { MULTIPLEX, sessionHref } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { client, openOf, sessionsAtom, usePlaceOf } from "./client.ts"
import { useTitleOf } from "./SessionMenu.tsx"

/** Opens Dave, and says when he waits for me. */
export const DaveButton = ({
  open,
  onToggle,
}: {
  readonly open: boolean
  readonly onToggle: () => void
}) => {
  const t = useT(SessionsMessages)
  const { value: all = [] } = useLoadable(sessionsAtom)
  const dave = all.find((one) => one.origin === "dave" && one.open)
  const waits = dave !== undefined && asksMe(dave.state)
  return (
    <RailButton
      look="brand"
      icon={Sparkles}
      label={t("dave")}
      aria-expanded={open}
      working={dave?.state === "working"}
      mark={waits ? <StateMark state={dave.state} iconOnly /> : undefined}
      onClick={onToggle}
    />
  )
}

/** The open sessions, one click away from any page. */
export const SessionsButton = () => {
  const t = useT(SessionsMessages)
  const titleOf = useTitleOf()
  const placeOf = usePlaceOf()
  const path = usePath()
  const { value } = useLoadable(sessionsAtom)
  const { run: close } = useRun(client.mutation("CloseSession"))
  const [shown, setShown] = useState(false)
  const open = openOf(value ?? [])
  const waiting = open.filter(({ state }) => asksMe(state)).length
  return (
    <Popover
      focusPanel
      side="left"
      align="end"
      className="w-96 p-0!"
      aria-label={t("sessions")}
      open={shown}
      onOpenChange={setShown}
      trigger={
        <RailButton
          icon={MessagesSquare}
          label={t("sessions")}
          look={waiting > 0 ? "waiting" : undefined}
          working={open.some(({ state }) => state === "working")}
          count={
            waiting > 0
              ? { value: waiting, tone: "waiting", label: t("waitForMe", { count: waiting }) }
              : open.length > 0
                ? {
                    value: open.length,
                    tone: "accent",
                    label: t("underWay", { count: open.length }),
                  }
                : undefined
          }
        />
      }
    >
      <SessionList
        title={t("sessions")}
        sessions={open.map((session) => ({
          key: session.id,
          title: titleOf(session),
          href: sessionHref(session.id),
          state: session.state,
          place: placeOf(session),
          meta: <RelativeTime at={session.lastAt} />,
          current: path === sessionHref(session.id),
        }))}
        onOpen={() => setShown(false)}
        onClose={(id) => void close({ payload: { id } })}
        empty={t("nothingOpen")}
        footer={
          <>
            <Button size="sm" icon={LayoutGrid} href={MULTIPLEX} onClick={() => setShown(false)}>
              {t("multiplex")}
            </Button>
            <Button size="sm" variant="ghost" href="/sessions" onClick={() => setShown(false)}>
              {t("seeAll")}
            </Button>
          </>
        }
      />
    </Popover>
  )
}
