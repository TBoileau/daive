import type { PageProps } from "@daive/sdk/contracts/ui"
import { useLoadable, useRun } from "@daive/sdk/web"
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
  ToolCall,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Square } from "lucide-react"
import { useState } from "react"
import {
  type ActionEntry,
  type Answer,
  type Run,
  type RunEntry,
  waitingIn,
} from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { automationHref, client, runAtom } from "./client.ts"
import { Link, RunBadge } from "./look.tsx"

/** A run: what it said and did, as it does it, and what it asks me. */
export const RunPage = ({ params }: PageProps) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(runAtom(params.id ?? ""))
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
              description={run.event === null ? t("startedByMe") : run.event.title}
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
  return (
    <div className="flex flex-col gap-3">
      <GroupLabel>{t("details")}</GroupLabel>
      <DataList
        layout="stacked"
        items={[
          {
            key: t(run.kind),
            value: <Link href={automationHref(run.kind, run.name)}>{run.name}</Link>,
          },
          {
            key: t("startedBy"),
            value:
              run.event === null ? t("me") : <Link href={run.event.href}>{run.event.title}</Link>,
          },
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
