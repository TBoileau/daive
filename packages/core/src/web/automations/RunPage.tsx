import type { PageProps } from "@daive/sdk/contracts/ui"
import { runnablesAtom, useLoadable, useRun, workspacesAtom } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  Button,
  CodeBlock,
  DataList,
  Duration,
  Elapsed,
  GroupLabel,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Section,
  ToolCall,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Square } from "lucide-react"
import { useState } from "react"
import {
  type ActionEntry,
  type Answer,
  hookHref,
  type Run,
  type RunEntry,
  runHref,
  waitingIn,
} from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { sessionHref } from "../../shared/sessions.ts"
import { workspaceHref } from "../../shared/work.ts"
import { client, runAtom } from "./client.ts"
import { Link, RunBadge, useKindLook } from "./look.tsx"
import { useStarter } from "./RunsPage.tsx"

/** A run: what it said and did, as it does it, and what it asks me. */
export const RunPage = ({ params }: PageProps) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(runAtom(params.id ?? ""))
  const starterOf = useStarter()
  const stop = useRun(client.mutation("StopRun"))
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("runsUnreadable")}
      onRetry={retry}
    >
      {(run) => (
        <Page
          header={
            <PageHeader
              size="detail"
              breadcrumb={[{ label: t("runs"), href: "/automations/runs" }]}
              title={run.name}
              documentTitle={run.name}
              description={run.item?.title ?? run.event?.title ?? starterOf(run.by)}
              status={<RunBadge status={run.status} waits={waitingIn(run).length > 0} />}
              actions={
                run.status !== "running" ? null : (
                  <Button
                    icon={Square}
                    pending={stop.pending}
                    onClick={() => void stop.run({ payload: { id: run.id } })}
                  >
                    {t("stop")}
                  </Button>
                )
              }
            />
          }
          aside={<Details run={run} />}
        >
          {run.problem === null ? null : (
            <Banner tone={run.status === "failed" ? "danger" : "warning"}>
              {text(run.problem)}
            </Banner>
          )}
          {run.autoProblem === undefined ? null : (
            <Banner tone="warning">{text(run.autoProblem)}</Banner>
          )}
          {run.entries.length === 0 ? (
            <p className="text-body text-tertiary">{t("nothingYet")}</p>
          ) : (
            <ol className="flex flex-col gap-4" aria-label={run.name}>
              {run.entries.map((entry) => (
                <li key={entry.id}>
                  <Entry run={run} entry={entry} />
                </li>
              ))}
            </ol>
          )}
          {run.outputs === null ? null : <Values title={t("outputs")} values={run.outputs} />}
          {Object.keys(run.inputs).length === 0 ? null : (
            <Values title={t("inputs")} values={run.inputs} />
          )}
        </Page>
      )}
    </AsyncContent>
  )
}

const Entry = ({ run, entry }: { readonly run: Run; readonly entry: RunEntry }) => {
  if (entry.kind === "action") return <Act run={run} entry={entry} />
  return run.kind === "agent" ? (
    <Markdown source={entry.text} variant="docs" />
  ) : (
    <pre className="font-mono text-mono whitespace-pre-wrap text-secondary">{entry.text}</pre>
  )
}

const STATUS = {
  waiting: "pending",
  running: "running",
  done: "done",
  refused: "denied",
  failed: "failed",
  cut: "failed",
} as const

/** Something it did or wants to do: whole in sight while it waits for my answer. */
const Act = ({ run, entry }: { readonly run: Run; readonly entry: ActionEntry }) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const answer = useRun(client.mutation("AnswerRun"))
  const waits = entry.outcome === "waiting"
  const [said, setSaid] = useState<Answer>("yes")
  const button = (one: Answer, label: string, variant?: "primary") => (
    <Button
      variant={variant}
      pending={answer.pending && said === one}
      disabled={answer.pending && said !== one}
      onClick={() => {
        setSaid(one)
        void answer.run({ payload: { entry: entry.id, answer: one } })
      }}
    >
      {label}
    </Button>
  )
  const always = entry.always
  // A script has no one to judge what it does.
  const auto = run.kind === "agent" && run.auto !== true
  return (
    <ToolCall
      // Folded again once I answered.
      key={String(waits)}
      title={text(entry.about)}
      target={entry.action}
      status={STATUS[entry.outcome]}
      defaultOpen={waits}
      actions={
        waits ? (
          <>
            {button("yes", t("allow"), "primary")}
            {always === undefined ? null : button("always", t("alwaysAllow"))}
            {auto ? button("auto", t("autoMode")) : null}
            {button("no", t("refuse"))}
            <p className="basis-full text-small text-secondary">
              {always === undefined ? null : (
                <span className="block">{t("alwaysHint", { what: always.join(", ") })}</span>
              )}
              {auto ? <span className="block">{t("autoHint")}</span> : null}
            </p>
          </>
        ) : undefined
      }
    >
      {entry.problem === null ? null : <p className="text-danger">{text(entry.problem)}</p>}
      <CodeBlock code={entry.input} language="json" wrap />
    </ToolCall>
  )
}

const Details = ({ run }: { readonly run: Run }) => {
  const t = useT(AutomationsMessages)
  const lookOf = useKindLook()
  const { value: work } = useLoadable(workspacesAtom)
  const { value: runnables } = useLoadable(runnablesAtom)
  const runnable = runnables?.runnables.find(
    ({ kind, id }) => kind === run.kind && id === run.runnable,
  )
  const workspace = work?.workspaces.find(({ id }) => id === run.workspace)
  const { by } = run
  const byHref =
    by.type === "hook"
      ? hookHref(by.id)
      : by.type === "run"
        ? runHref(by.id)
        : by.type === "session"
          ? sessionHref(by.id)
          : null
  return (
    <div className="flex flex-col gap-3">
      <GroupLabel>{t("details")}</GroupLabel>
      <DataList
        layout="stacked"
        items={[
          {
            key: lookOf(run.kind).name,
            value: runnable === undefined ? run.name : <Link href={runnable.href}>{run.name}</Link>,
          },
          ...(run.item === null
            ? []
            : [
                {
                  key: t("worksOn"),
                  value: <Link href={run.item.href}>{run.item.title}</Link>,
                },
              ]),
          {
            key: t("startedBy"),
            value:
              by.type === "me" || byHref === null ? (
                t("me")
              ) : (
                <Link href={byHref}>{by.name || t(by.type)}</Link>
              ),
          },
          ...(run.event === null
            ? []
            : [{ key: t("event"), value: <Link href={run.event.href}>{run.event.title}</Link> }]),
          ...(run.workspace === null
            ? []
            : [
                {
                  key: t("workspace"),
                  value:
                    workspace === undefined ? (
                      run.workspace
                    ) : (
                      <Link href={workspaceHref(workspace.id)}>{workspace.name}</Link>
                    ),
                },
              ]),
          { key: t("folder"), value: run.folder, mono: true },
          ...(run.branch === null ? [] : [{ key: t("branch"), value: run.branch, mono: true }]),
          ...(run.auto === true ? [{ key: t("autoMode"), value: t("autoOn") }] : []),
          { key: t("started"), value: <RelativeTime at={run.startedAt} /> },
          {
            key: t("took"),
            value:
              run.endedAt === null ? (
                <Elapsed from={run.startedAt} />
              ) : (
                <Duration ms={run.endedAt - run.startedAt} />
              ),
          },
        ]}
      />
    </div>
  )
}

/** What it was given, or what it gave. */
const Values = ({ title, values }: { readonly title: string; readonly values: unknown }) => (
  <Section title={title}>
    <CodeBlock code={JSON.stringify(values, null, 2)} language="json" wrap />
  </Section>
)
