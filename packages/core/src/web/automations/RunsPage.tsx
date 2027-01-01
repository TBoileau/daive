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
import { History } from "lucide-react"
import { type RunSummary, runHref } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { runsAtom } from "./client.ts"
import { RunBadge, useKindLook } from "./look.tsx"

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

/** Who started a run, in a few words. */
export const useStarter = () => {
  const t = useT(AutomationsMessages)
  return (by: RunSummary["by"]) =>
    by.type === "me" ? t("startedByMe") : t("startedByIt", { name: by.name || t(by.type) })
}

export const RunsList = ({ runs }: { readonly runs: ReadonlyArray<RunSummary> }) => {
  const t = useT(AutomationsMessages)
  const lookOf = useKindLook()
  const starterOf = useStarter()
  return (
    <List
      aria-label={t("runs")}
      items={runs}
      getKey={({ id }) => id}
      renderRow={(run) => {
        const { icon: Icon } = lookOf(run.kind)
        return (
          <Row
            href={runHref(run.id)}
            leading={<Icon aria-hidden className="size-4 text-tertiary" />}
            title={run.name}
            badges={<RunBadge status={run.status} waits={run.waits} />}
            meta={[run.item?.title, starterOf(run.by), run.branch].filter(Boolean)}
            trailing={<RelativeTime at={run.startedAt} />}
          />
        )
      }}
    />
  )
}
