import { useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Bot, History, ScrollText } from "lucide-react"
import { type RunSummary, runHref } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { runsAtom } from "./client.ts"
import { RunBadge } from "./look.tsx"

export const RunsPage = () => {
  const t = useT(AutomationsMessages)
  const { state, retry } = useLoadable(runsAtom)
  return (
    <Page
      header={
        <PageHeader title={t("runs")} documentTitle={t("runs")} description={t("runsHint")} />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("runsUnreadable")}
        onRetry={retry}
        isEmpty={(runs) => runs.length === 0}
        empty={<EmptyState icon={History} title={t("noRun")} description={t("noRunHint")} />}
      >
        {(runs) => <RunsList runs={runs} />}
      </AsyncContent>
    </Page>
  )
}

const ICONS = { agent: Bot, script: ScrollText } as const

export const RunsList = ({ runs }: { readonly runs: ReadonlyArray<RunSummary> }) => {
  const t = useT(AutomationsMessages)
  return (
    <List
      aria-label={t("runs")}
      items={runs}
      getKey={({ id }) => id}
      renderRow={(run) => {
        const Icon = ICONS[run.kind]
        return (
          <Row
            href={runHref(run.id)}
            leading={<Icon aria-hidden className="size-4 text-tertiary" />}
            title={run.name}
            badges={<RunBadge status={run.status} waits={run.waits} />}
            meta={run.event ?? t("startedByMe")}
            trailing={<RelativeTime at={run.startedAt} />}
          />
        )
      }}
    />
  )
}
