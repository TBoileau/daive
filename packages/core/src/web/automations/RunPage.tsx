import type { PageProps } from "@daive/sdk/contracts/ui"
import { HomeButton, runnablesAtom, useLoadable, useRun, workspacesAtom } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  Button,
  type ButtonProps,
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
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Square } from "lucide-react"
import { hookHref, type Run, runHref, waitingIn } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { sessionHref } from "../../shared/sessions.ts"
import { workspaceHref } from "../../shared/work.ts"
import { client, runAtom } from "./client.ts"
import { Link, RunBadge, useKindLook } from "./look.tsx"
import { Entry, RunProblem } from "./RunEntry.tsx"
import { useStarter } from "./RunsPage.tsx"

/** A run: what it said and did, as it does it, and what it asks me. */
export const RunPage = ({ params }: PageProps) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(runAtom(params.id ?? ""))
  const starterOf = useStarter()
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
                <>
                  <HomeButton prefix="run" id={run.id} />
                  {run.status === "running" ? <StopButton run={run.id} /> : null}
                </>
              }
            />
          }
          aside={<Details run={run} />}
        >
          <RunProblem run={run} />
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

export const StopButton = ({
  run,
  size,
}: {
  readonly run: string
  readonly size?: ButtonProps["size"]
}) => {
  const t = useT(AutomationsMessages)
  const stop = useRun(client.mutation("StopRun"))
  return (
    <Button
      icon={Square}
      size={size}
      pending={stop.pending}
      onClick={() => void stop.run({ payload: { id: run } })}
    >
      {t("stop")}
    </Button>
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
