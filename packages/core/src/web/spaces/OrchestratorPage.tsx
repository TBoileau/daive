import { templatesAtom, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  actionIconOf,
  asksMe,
  Button,
  Composer,
  Decisions,
  EmptyState,
  IconButton,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  RunningNow,
  Section,
  Standby,
  StandbySwitch,
  StateMark,
  Tracking,
} from "@daive/ui"
import { useFormatters, useT, useText } from "@daive/ui/i18n/react"
import { useAtom } from "@effect/atom-react"
import { Bot, MessagesSquare, Pin, PinOff, ShieldCheck, X } from "lucide-react"
import { type ReactNode, useState } from "react"
import { sessionHref } from "../../shared/sessions.ts"
import { type Desk, type ListedSpace, SETTINGS_PAGE, spaceHref } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { client as automations } from "../automations/client.ts"
import { WaitingList } from "../home/WaitingList.tsx"
import { CitedText, WithNames } from "../sessions/Cited.tsx"
import { client as sessions, threadAtom } from "../sessions/client.ts"
import { citedInAll, useComposerReferences } from "../sessions/references.ts"
import { ThreadView } from "../sessions/ThreadView.tsx"
import { client, deskAtom, draftAtom } from "./client.ts"
import { SpaceIcon } from "./look.tsx"
import { Filled, SpaceProvider } from "./PageView.tsx"
import { Waiting } from "./Waiting.tsx"

/** Where its orchestrator and I meet: what it needs of me, what runs, where the work is at. */
export const OrchestratorPage = ({
  space,
  banner,
}: {
  readonly space: ListedSpace
  readonly banner: ReactNode
}) => {
  const t = useT(SpacesMessages)
  const { state, value, retry } = useLoadable(deskAtom(space.id))
  const standby = useRun(client.mutation("SetStandby"))
  const onStandby = (on: boolean) => void standby.run({ payload: { id: space.id, on } })
  const isOn = value?.standby != null
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          title={t("orchestrator")}
          documentTitle={`${t("orchestrator")} · ${space.name}`}
          leading={<SpaceIcon space={space} />}
          description={space.name}
          status={value?.state == null ? undefined : <StateMark state={value.state} />}
          actions={
            <>
              {value?.session == null ? null : (
                <Button variant="ghost" icon={MessagesSquare} href={sessionHref(value.session)}>
                  {t("transcript")}
                </Button>
              )}
              {value === undefined || space.archived ? null : (
                <StandbySwitch on={isOn} pending={standby.pending} onChange={onStandby} />
              )}
            </>
          }
        />
      }
    >
      {banner}
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("deskUnreadable")}
        onRetry={retry}
      >
        {(desk) => (
          <SpaceProvider value={space}>
            <Standby
              on={isOn && !space.archived}
              onChange={onStandby}
              pending={standby.pending}
              reason={<Reason desk={desk} />}
              since={
                desk.standby === null || desk.standby.since === 0 ? undefined : (
                  <RelativeTime at={desk.standby.since} />
                )
              }
              queued={desk.queued}
            >
              <Shown space={space} desk={desk} />
            </Standby>
            {desk.session === null ? null : <Said session={desk.session} />}
            <Say space={space} isOn={isOn} />
          </SpaceProvider>
        )}
      </AsyncContent>
    </Page>
  )
}

const Reason = ({ desk: { standby } }: { readonly desk: Desk }) => {
  const t = useT(SpacesMessages)
  const text = useText()
  if (standby === null) return null
  return standby.since === 0
    ? t("notStarted")
    : standby.reason === null
      ? null
      : text(standby.reason)
}

const Shown = ({ space, desk }: { readonly space: ListedSpace; readonly desk: Desk }) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const f = useFormatters()
  const { id } = space
  const { value: all } = useLoadable(templatesAtom)
  const stopSession = useRun(sessions.mutation("InterruptSession"))
  const stopRun = useRun(automations.mutation("StopRun"))
  const pin = useRun(client.mutation("PinOnDesk"))
  const takeOff = useRun(client.mutation("TakeOffDesk"))
  const correct = useRun(client.mutation("CorrectDecision"))
  const see = useRun(client.mutation("SeeDecisions"))
  const [stopping, setStopping] = useState<ReadonlyArray<string>>([])
  const { waiting, templates, tracking, decisions, orders, spent } = desk
  const running = desk.running.filter(({ state }) => state === "working" || asksMe(state))
  const said = [
    ...waiting.map(({ why }) => why),
    ...(tracking?.items ?? []).map(({ note }) => note),
    ...decisions.map(({ reason }) => reason),
  ]
  const mine = waiting.filter(({ blocks }) => !blocks)
  const mayNothing = orders.starts.length + orders.accepts.length === 0
  const stop = async (key: string) => {
    const one = running.find((other) => other.id === key)
    if (one === undefined) return
    setStopping((now) => [...now, key])
    const payload = { id: key }
    await (one.type === "session" ? stopSession : stopRun).run({ payload })
    setStopping((now) => now.filter((other) => other !== key))
  }
  // What I pinned stays first, where it was.
  const shown = [
    ...templates.filter(({ pinned }) => pinned),
    ...templates.filter(({ pinned }) => !pinned),
  ]
  return (
    <WithNames cited={citedInAll(said)}>
      <div className="flex min-w-0 flex-col gap-8">
        <Waiting waiting={waiting} />
        {desk.session === null && running.length === 0 ? (
          <EmptyState
            icon={Bot}
            title={t("deskEmpty")}
            description={t("deskEmptyHint")}
            primary={
              <Button icon={ShieldCheck} href={`${spaceHref(id, SETTINGS_PAGE)}?tab=orders`}>
                {t("sayOrders")}
              </Button>
            }
          />
        ) : (
          <RunningNow
            title={t("running")}
            empty={t("nothingRuns")}
            items={running.map(({ id: key, title, href, state, at }) => ({
              ...{ key, title, href, state, time: <RelativeTime at={at} /> },
              stopping: stopping.includes(key),
            }))}
            onStop={(key) => void stop(key)}
          />
        )}
        {shown.length === 0 ? null : (
          <div className="grid items-start gap-4 @4xl:grid-cols-2">
            {shown.map(({ id: placed, template, name, inputs, pinned }) => (
              <Filled
                key={placed}
                template={template}
                name={text(name)}
                inputs={inputs}
                info={all?.find((one) => one.id === template)}
                actions={
                  <>
                    <IconButton
                      icon={pinned ? PinOff : Pin}
                      size="sm"
                      label={t(pinned ? "unpin" : "pin", { name: text(name) })}
                      onClick={() => void pin.run({ payload: { id, placed, pinned: !pinned } })}
                    />
                    <IconButton
                      icon={X}
                      size="sm"
                      label={t("takeAway", { name: text(name) })}
                      onClick={() => void takeOff.run({ payload: { id, placed } })}
                    />
                  </>
                }
              />
            ))}
          </div>
        )}
        {tracking === null || tracking.items.length === 0 ? null : (
          <TrackedWork id={id} tracking={tracking} />
        )}
        {decisions.length === 0 ? null : (
          <Decisions
            title={t("decisions")}
            decisions={decisions
              .toReversed()
              .map(({ id: key, at, title, reason, about, correction }) => ({
                ...{ key, title, time: <RelativeTime at={at} /> },
                reason: <CitedText>{reason}</CitedText>,
                about: about ?? undefined,
                correction: correction ?? undefined,
              }))}
            onCorrect={async (decision, words) =>
              (await correct.run({ payload: { id, decision, words } })) !== null
            }
            onSeen={(decisions) => void see.run({ payload: { id, decisions } })}
          />
        )}
        {mine.length === 0 ? null : (
          <Section title={t("mine")} count={mine.length}>
            <WaitingList aria-label={t("mine")} items={mine} />
          </Section>
        )}
        <p className="text-small text-tertiary">
          {mayNothing
            ? t("mayNothing")
            : t("mayDo", { count: orders.starts.length + orders.accepts.length })}{" "}
          {orders.limit === null
            ? t("used", { share: f.percent(spent / 100) })
            : t("usedOf", {
                share: f.percent(spent / 100),
                limit: f.percent(orders.limit / 100),
              })}{" "}
          <a
            className="text-accent hover:underline"
            href={`${spaceHref(id, SETTINGS_PAGE)}?tab=orders`}
          >
            {t("changeOrders")}
          </a>
        </p>
      </div>
    </WithNames>
  )
}

const TrackedWork = ({
  id,
  tracking: { look, states, items },
}: {
  readonly id: string
  readonly tracking: NonNullable<Desk["tracking"]>
}) => {
  const t = useT(SpacesMessages)
  const move = useRun(client.mutation("MoveTracked"))
  const setLook = useRun(client.mutation("SetTrackingLook"))
  const places = items.map(({ key, state }) => ({ key, state }))
  return (
    <Section title={t("tracking")} count={items.length}>
      <Tracking
        aria-label={t("tracking")}
        look={look}
        onLook={(look) => void setLook.run({ payload: { id, look } })}
        states={states.map((state) => ({ ...state, icon: actionIconOf(state.icon) }))}
        items={items.map(({ href, note, ...item }) => ({
          ...{
            ...item,
            note: note === "" ? undefined : <CitedText>{note}</CitedText>,
            href: href ?? undefined,
          },
        }))}
        onMove={async (places) =>
          (await move.run({ payload: { id, places } })) === null
            ? SpacesMessages.text("notMoved")
            : null
        }
        onRemove={(key) =>
          void move.run({ payload: { id, places: places.filter((one) => one.key !== key) } })
        }
      />
    </Section>
  )
}

/** The last thing it said: an answer to me, or what it is at. All the rest is in its conversation. */
const Said = ({ session }: { readonly session: string }) => {
  const { value } = useLoadable(threadAtom(session))
  const last = value?.entries?.findLast(
    (entry) =>
      (entry.kind === "claude" && entry.text !== "") ||
      (entry.kind === "note" && entry.tone === "danger"),
  )
  const t = useT(SpacesMessages)
  return last === undefined ? null : (
    <ThreadView entries={[last]} author={t("orchestrator")} working={false} />
  )
}

/** Says something to the orchestrator: an order, a change of plan, a question. */
const Say = ({ space, isOn }: { readonly space: ListedSpace; readonly isOn: boolean }) => {
  const t = useT(SpacesMessages)
  const { id } = space
  const [draft, setDraft] = useAtom(draftAtom(id))
  const { run, pending } = useRun(client.mutation("TellOrchestrator"))
  return (
    <div className="sticky bottom-0 z-10 bg-surface pt-2 pb-4">
      <Composer
        value={draft}
        onChange={setDraft}
        placeholder={t("sayToIt")}
        busy={pending}
        disabledReason={space.archived ? t("isArchived") : isOn ? t("resumeFirst") : undefined}
        {...useComposerReferences(`space ${id}`)}
        onSend={async (text) => {
          setDraft("")
          const done = await run({ payload: { id, text } })
          // It was not heard: it goes back before what was typed since.
          if (done === null) setDraft((since) => [text, since].filter(Boolean).join("\n"))
        }}
      />
    </div>
  )
}
