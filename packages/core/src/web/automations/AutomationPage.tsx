import type { PageProps } from "@daive/sdk/contracts/ui"
import { navigate, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  Button,
  Card,
  CodeBlock,
  DataList,
  GroupLabel,
  ListSkeleton,
  Page,
  PageHeader,
  PageNotFound,
  Section,
  Switch,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Play } from "lucide-react"
import { type AutomationKind, type ListedAutomation, runHref } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { actionsAtom, automationsAtom, client, eventsAtom, listHref, runsAtom } from "./client.ts"
import { TriggerBadge } from "./look.tsx"
import { RunsList } from "./RunsPage.tsx"

export const AgentPage = ({ params }: PageProps) => (
  <AutomationPage kind="agent" name={params.name ?? ""} />
)
export const ScriptPage = ({ params }: PageProps) => (
  <AutomationPage kind="script" name={params.name ?? ""} />
)

/** An agent or a script: what it may do and says it does, whether it starts alone, its runs. */
const AutomationPage = ({
  kind,
  name,
}: {
  readonly kind: AutomationKind
  readonly name: string
}) => {
  const t = useT(AutomationsMessages)
  const { state, retry } = useLoadable(automationsAtom)
  const { value: runs = [] } = useLoadable(runsAtom)
  const start = useRun(client.mutation("StartAutomation"))
  const list = { label: t(kind === "agent" ? "agents" : "scripts"), href: listHref(kind) }
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {({ automations }) => {
        const automation = automations.find((one) => one.kind === kind && one.name === name)
        if (automation === undefined) {
          return <PageNotFound title={name} description={t("unknown")} back={list} />
        }
        const { id, description, trigger, source } = automation
        const mine = runs.filter((run) => run.automation === id)
        const runNow = async () => {
          const started = await start.run({ payload: { id } })
          if (started !== null) navigate(runHref(started.value))
        }
        return (
          <Page
            header={
              <PageHeader
                size="detail"
                breadcrumb={[list]}
                title={name}
                documentTitle={name}
                description={description}
                status={<TriggerBadge trigger={trigger} />}
                actions={
                  <Button variant="primary" icon={Play} pending={start.pending} onClick={runNow}>
                    {t("runNow")}
                  </Button>
                }
              />
            }
            aside={<Details automation={automation} />}
          >
            <div className="flex flex-col gap-8">
              {trigger === "none" ? null : <StartsAlone automation={automation} />}
              <Section title={t(kind === "agent" ? "instructions" : "code")}>
                {kind === "agent" ? (
                  <Markdown source={source} variant="docs" />
                ) : (
                  <CodeBlock code={source} language="ts" filename={automation.file} />
                )}
              </Section>
              <Section title={t("lastRuns")} count={mine.length}>
                {mine.length === 0 ? (
                  <p className="text-body text-tertiary">{t("notRunYet")}</p>
                ) : (
                  <RunsList runs={mine.slice(0, 5)} />
                )}
              </Section>
            </div>
          </Page>
        )
      }}
    </AsyncContent>
  )
}

/** Lets it start on its event, as its file is now. */
const StartsAlone = ({
  automation: { id, digest, trigger, neverAlone },
}: {
  readonly automation: ListedAutomation
}) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const turnOn = useRun(client.mutation("TurnOn"))
  const turnOff = useRun(client.mutation("TurnOff"))
  return (
    <div className="flex flex-col gap-3">
      {trigger === "changed" ? <Banner tone="warning">{t("changedHint")}</Banner> : null}
      <Card>
        <Switch
          checked={trigger === "on"}
          disabledReason={neverAlone === null ? undefined : text(neverAlone)}
          pending={turnOn.pending || turnOff.pending}
          onChange={(on) =>
            void (on ? turnOn.run({ payload: { id, digest } }) : turnOff.run({ payload: { id } }))
          }
          label={t("turnOnLabel")}
          description={t("turnOnHint")}
        />
      </Card>
    </div>
  )
}

const Details = ({
  automation: { kind, file, on, model, actions, tools },
}: {
  readonly automation: ListedAutomation
}) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { value: offered } = useLoadable(actionsAtom)
  const { value: events } = useLoadable(eventsAtom)
  const event = events?.types.find(({ type }) => type === on)
  const may = [
    ...(kind === "agent" ? [t("readsProject")] : []),
    ...actions.map((action) => {
      // Until they are read, nothing says that no plugin offers it.
      if (offered === undefined) return action
      const known = offered.find(({ id }) => id === action)
      return known === undefined ? t("notOffered", { action }) : text(known.title)
    }),
    ...tools.map((tool) => t("usesTool", { tool })),
  ]
  return (
    <>
      <div className="flex flex-col gap-3">
        <GroupLabel>{t("mayDo")}</GroupLabel>
        <ul className="flex list-disc flex-col gap-1.5 pl-4 text-body text-secondary">
          {(may.length === 0 ? [t("mayDoNothing")] : may).map((words) => (
            <li key={words}>{words}</li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-3">
        <GroupLabel>{t("details")}</GroupLabel>
        <DataList
          layout="stacked"
          items={[
            {
              key: t("startsOn"),
              value:
                on === null
                  ? t("startsByHand")
                  : event !== undefined
                    ? text(event.title)
                    : events === undefined
                      ? on
                      : t("unknownEvent", { type: on }),
            },
            { key: t("file"), value: <span className="font-mono text-mono">{file}</span> },
            ...(model === null ? [] : [{ key: t("model"), value: model }]),
          ]}
        />
      </div>
    </>
  )
}
