import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { runnablesAtom, TemplateBox, useLoadable, useStart } from "@daive/sdk/web"
import {
  actionIconOf,
  Button,
  CodeBlock,
  Duration,
  Elapsed,
  List,
  Loadable,
  RelativeTime,
  Row,
  StateMark,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { MessagesSquare, Play, Webhook } from "lucide-react"
import {
  hookHref,
  type Run,
  type RunSummary,
  runHref,
  waitingIn,
} from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { sessionHref } from "../../shared/sessions.ts"
import { TemplateMessages } from "../../shared/templateMessages.ts"
import { sessionsAtom } from "../sessions/client.ts"
import { useTitleOf } from "../sessions/SessionMenu.tsx"
import { endedRunAtom, eventsAtom, hooksAtom, runAtom, runsAtom } from "./client.ts"
import { ListeningBadge, RunBadge, useKindLook } from "./look.tsx"
import { Act, Entry, RunProblem } from "./RunEntry.tsx"
import { StopButton } from "./RunPage.tsx"
import { useStarter } from "./RunsPage.tsx"
import { useRunnableName } from "./useRunnableName.ts"

type OfRun = TemplateGiven<{ readonly run: string }>

const useRunBox = ({ template, inputs: { run: id } }: OfRun) => {
  const t = useT(TemplateMessages)
  const text = useText()
  const lookOf = useKindLook()
  const { state, value, retry } = useLoadable(runAtom(id))
  return {
    title: value?.name ?? text(template.name),
    icon: value === undefined ? actionIconOf(template.icon) : lookOf(value.kind).icon,
    href: runHref(id),
    state,
    errorTitle: t("runUnreadable"),
    onRetry: retry,
    actions: value?.status === "running" ? <StopButton run={value.id} size="sm" /> : undefined,
  }
}

/** Where a run is at and what it asks, then what it gave: the rest is in its log. */
const LiveRun = (props: OfRun) => (
  <TemplateBox {...useRunBox(props)}>
    {(run) => (
      <div className="flex flex-col gap-3">
        <RunHead run={run} />
        <WhereItIs run={run} />
      </div>
    )}
  </TemplateBox>
)

const RunHead = ({ run }: { readonly run: Run }) => {
  const starterOf = useStarter()
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-secondary">
      <RunBadge status={run.status} waits={waitingIn(run).length > 0} />
      <span className="min-w-0 truncate">
        {run.item?.title ?? run.event?.title ?? starterOf(run.by)}
      </span>
      <span className="ml-auto text-tertiary tabular-nums">
        {run.endedAt === null ? (
          <Elapsed from={run.startedAt} />
        ) : (
          <Duration ms={run.endedAt - run.startedAt} />
        )}
      </span>
    </p>
  )
}

const WhereItIs = ({ run }: { readonly run: Run }) => {
  const t = useT(AutomationsMessages)
  const asked = waitingIn(run)
  const last = run.entries.at(-1)
  if (asked.length > 0) {
    return asked.map((entry) => <Act key={entry.id} run={run} entry={entry} />)
  }
  return (
    <>
      <RunProblem run={run} />
      {run.outputs === null ? null : (
        <CodeBlock code={JSON.stringify(run.outputs, null, 2)} language="json" wrap />
      )}
      {last === undefined ? (
        run.problem === null && run.outputs === null ? (
          <p className="text-body text-tertiary">{t("nothingYet")}</p>
        ) : null
      ) : run.outputs === null ? (
        <Entry run={run} entry={last} />
      ) : null}
    </>
  )
}

const Log = (props: OfRun) => {
  const t = useT(AutomationsMessages)
  const box = useRunBox(props)
  return (
    <TemplateBox
      {...box}
      isEmpty={({ entries, problem }) => entries.length === 0 && problem === null}
      empty={t("nothingYet")}
    >
      {(run) => (
        <div className="flex flex-col gap-3">
          <RunHead run={run} />
          <RunProblem run={run} />
          <ol className="flex flex-col gap-3" aria-label={box.title}>
            {run.entries.map((entry) => (
              <li key={entry.id}>
                <Entry run={run} entry={entry} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </TemplateBox>
  )
}

/** Agents, scripts and sessions at work, those that ask me something first. */
const Running = ({ template }: TemplateGiven<unknown>) => {
  const t = useT(TemplateMessages)
  const text = useText()
  const lookOf = useKindLook()
  const titleOf = useTitleOf()
  const runs = useLoadable(runsAtom)
  const sessions = useLoadable(sessionsAtom)
  const title = text(template.name)
  const all = [
    ...(runs.value ?? [])
      .filter(({ status }) => status === "running")
      .map((run) => ({
        ...{ href: runHref(run.id), title: run.name, at: run.startedAt, asks: run.waits },
        ...{ meta: run.item?.title, icon: lookOf(run.kind).icon },
        mark: <RunBadge status={run.status} waits={run.waits} />,
      })),
    ...(sessions.value ?? [])
      .filter(({ state, requests }) => state === "working" || requests.length > 0)
      .map((session) => ({
        ...{ href: sessionHref(session.id), title: titleOf(session), at: session.lastAt },
        ...{ asks: session.requests.length > 0, meta: session.item?.title, icon: MessagesSquare },
        mark: <StateMark state={session.state} />,
      })),
  ].toSorted((a, b) => Number(b.asks) - Number(a.asks) || b.at - a.at)
  const isRead = runs.value !== undefined && sessions.value !== undefined
  const failed = [runs, sessions].find(({ state }) => state._tag === "Failed")
  return (
    <TemplateBox
      title={title}
      icon={actionIconOf(template.icon)}
      count={all.length === 0 ? undefined : all.length}
      padding="none"
      state={
        failed?.state._tag === "Failed"
          ? Loadable.failed(
              failed.state.error,
              isRead ? { value: all, at: failed.state.previous?.at ?? 0 } : undefined,
            )
          : isRead
            ? Loadable.ready(all)
            : Loadable.loading
      }
      isEmpty={(all) => all.length === 0}
      empty={t("nothingRuns")}
      errorTitle={t("runningUnreadable")}
      onRetry={failed?.retry}
    >
      {(all) => (
        <List
          variant="plain"
          aria-label={title}
          items={all}
          getKey={({ href }) => href}
          renderRow={({ href, title, meta, icon: Icon, mark, at }) => (
            <Row
              href={href}
              leading={<Icon aria-hidden className="size-4 text-tertiary" />}
              title={title}
              badges={mark}
              meta={meta}
              trailing={<RelativeTime at={at} />}
            />
          )}
        />
      )}
    </TemplateBox>
  )
}

const Hooks = ({ template }: TemplateGiven<unknown>) => {
  const t = useT(TemplateMessages)
  const words = useT(AutomationsMessages)
  const text = useText()
  const { state, value, retry } = useLoadable(hooksAtom)
  const { value: runs = [] } = useLoadable(runsAtom)
  const nameOf = useRunnableName()
  const title = text(template.name)
  return (
    <TemplateBox
      title={title}
      icon={actionIconOf(template.icon)}
      count={value?.hooks.length}
      href="/automations/hooks"
      padding="none"
      state={state}
      isEmpty={({ hooks }) => hooks.length === 0}
      empty={words("noHook")}
      errorTitle={words("hooksUnreadable")}
      onRetry={retry}
    >
      {({ hooks }) => (
        <List
          variant="plain"
          aria-label={title}
          items={hooks}
          getKey={({ id }) => id}
          renderRow={({ id, name, start, listening }) => {
            const last = runs.find(({ by }) => by.type === "hook" && by.id === id)
            return (
              <Row
                href={hookHref(id)}
                leading={<Webhook aria-hidden className="size-4 text-tertiary" />}
                title={name}
                badges={<ListeningBadge listening={listening} />}
                meta={last === undefined ? [nameOf(start), t("neverStarted")] : nameOf(start)}
                trailing={
                  last === undefined ? undefined : (
                    <span className="flex items-center gap-2">
                      <RunBadge status={last.status} waits={last.waits} />
                      <RelativeTime at={last.startedAt} />
                    </span>
                  )
                }
              />
            )
          }}
        />
      )}
    </TemplateBox>
  )
}

const Events = ({ template, inputs: { most } }: TemplateGiven<{ readonly most: number }>) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(eventsAtom)
  const title = text(template.name)
  return (
    <TemplateBox
      title={title}
      icon={actionIconOf(template.icon)}
      href="/automations/events"
      padding="none"
      state={state}
      isEmpty={({ events }) => events.length === 0}
      empty={t("noEvent")}
      errorTitle={t("eventsUnreadable")}
      onRetry={retry}
    >
      {({ events, types }) => (
        <List
          variant="plain"
          aria-label={title}
          items={events.slice(0, most)}
          getKey={({ id }) => id}
          renderRow={({ type, title, href, at }) => {
            const known = types.find((one) => one.type === type)
            return (
              <Row
                href={href}
                title={title}
                meta={known === undefined ? type : text(known.title)}
                trailing={<RelativeTime at={at} />}
              />
            )
          }}
        />
      )}
    </TemplateBox>
  )
}

const useRunnable = (kind: string | null, id: string) => {
  const { state, value, retry } = useLoadable(runnablesAtom)
  return { state, retry, one: value?.runnables.find((one) => one.kind === kind && one.id === id) }
}

/** What one agent or script gave the last times, the last one first. */
const Results = ({
  template,
  inputs: { runnable, most },
}: TemplateGiven<{ readonly runnable: string; readonly most: number }>) => {
  const t = useT(TemplateMessages)
  const words = useT(AutomationsMessages)
  const text = useText()
  const { one } = useRunnable(template.of, runnable)
  const { state, retry } = useLoadable(runsAtom)
  const ended = (runs: ReadonlyArray<RunSummary>) =>
    runs.filter(
      (run) => run.kind === template.of && run.runnable === runnable && run.status !== "running",
    )
  return (
    <TemplateBox
      title={one?.name ?? text(template.name)}
      icon={actionIconOf(one?.icon ?? template.icon)}
      href={one?.href}
      state={state}
      isEmpty={(runs) => ended(runs).length === 0}
      empty={t("noResult")}
      errorTitle={words("runsUnreadable")}
      onRetry={retry}
    >
      {(runs) => (
        <ol className="flex flex-col gap-5">
          {ended(runs)
            .slice(0, most)
            .map((run) => (
              <li key={run.id} className="flex flex-col gap-2">
                <a href={runHref(run.id)} className="flex items-center gap-3 text-small">
                  <RunBadge status={run.status} waits={false} />
                  <span className="min-w-0 truncate text-primary">{run.item?.title}</span>
                  <span className="ml-auto shrink-0 text-tertiary">
                    <RelativeTime at={run.startedAt} />
                  </span>
                </a>
                <Result id={run.id} />
              </li>
            ))}
        </ol>
      )}
    </TemplateBox>
  )
}

const Result = ({ id }: { readonly id: string }) => {
  const { value: run } = useLoadable(endedRunAtom(id))
  return run === undefined ? null : <WhereItIs run={run} />
}

/** A button that starts one agent or script: what it needs is asked as from its page. */
const Start = ({
  template,
  inputs: { runnable },
}: TemplateGiven<{ readonly runnable: string }>) => {
  const t = useT(TemplateMessages)
  const text = useText()
  const { one, state, retry } = useRunnable(template.of, runnable)
  const { start, from, launcher } = useStart(template.of ?? "")
  const { value: runs = [] } = useLoadable(runsAtom)
  const last = runs.find((run) => run.kind === template.of && run.runnable === runnable)
  return (
    <TemplateBox
      title={one?.name ?? text(template.name)}
      icon={actionIconOf(one?.icon ?? template.icon)}
      href={one?.href}
      state={state}
      errorTitle={t("startUnreadable")}
      onRetry={retry}
    >
      {() => {
        if (one === undefined) return <p className="text-body text-tertiary">{t("gone")}</p>
        const needed = from(one)
        return (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              icon={Play}
              onClick={() => start(one)}
              disabledReason={needed === null ? undefined : t("startsFrom", { items: needed })}
            >
              {t("startIt")}
            </Button>
            {last === undefined ? null : (
              <a href={runHref(last.id)} className="flex items-center gap-2 text-small">
                <RunBadge status={last.status} waits={last.waits} />
                <RelativeTime at={last.startedAt} />
              </a>
            )}
            {launcher}
          </div>
        )
      }}
    </TemplateBox>
  )
}

/** Those that are declared, then those that every kind of thing that runs has. */
export const automationsTemplates = {
  ...{ run: LiveRun, log: Log, running: Running, hooks: Hooks, events: Events },
  ...{ results: Results, start: Start },
}
