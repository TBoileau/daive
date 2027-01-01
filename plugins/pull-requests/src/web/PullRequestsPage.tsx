import {
  SourceMark,
  SourceProblems,
  SourcesFreshness,
  useFilters,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
  SearchField,
  SegmentedControl,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { GitPullRequest, Plus, SearchX } from "lucide-react"
import { useState } from "react"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { PullRequest } from "../shared/pullRequest.ts"
import { pullHref } from "../shared/pullRequest.ts"
import { stageOf } from "../shared/rules.ts"
import { client, pullsAtom } from "./client.ts"
import { filtered, filtersIn } from "./filters.ts"
import { Size, StageBadge } from "./look.tsx"
import { NewPullRequestDialog } from "./NewPullRequestDialog.tsx"

export const PullRequestsPage = () => {
  const t = useT(PullRequestsMessages)
  const [filters, change] = useFilters(filtersIn)
  const [creating, setCreating] = useState(false)
  const { state, value, retry } = useLoadable(pullsAtom)
  const refresh = useRun(client.mutation("RefreshPullRequests"))
  const sources = value?.sources ?? []
  return (
    <Page
      header={
        <PageHeader
          title={t("pullRequests")}
          documentTitle={t("pullRequests")}
          actions={
            <>
              <SourcesFreshness
                sources={sources}
                pending={refresh.pending}
                onRefresh={() => void refresh.run({ payload: undefined })}
              />
              {sources.length === 0 ? null : (
                <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                  {t("newPull")}
                </Button>
              )}
            </>
          }
          toolbar={
            <>
              <SearchField
                pageSearch
                className="w-64!"
                value={filters.search}
                onChange={(search) => change({ search })}
                placeholder={t("searchPlaceholder")}
              />
              <SegmentedControl
                aria-label={t("show")}
                value={filters.show}
                onChange={(show) => change({ show })}
                options={[
                  { value: "waiting", label: t("showWaiting") },
                  { value: "open", label: t("showOpen") },
                  { value: "all", label: t("showAll") },
                ]}
              />
            </>
          }
        />
      }
    >
      <SourceProblems sources={sources} />
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("unreadable")}
        onRetry={retry}
        isEmpty={({ pulls }) => pulls.length === 0}
        empty={<EmptyState icon={GitPullRequest} title={t("none")} description={t("noneHint")} />}
      >
        {({ pulls }) => {
          const shown = filtered(pulls, filters)
          return shown.length === 0 ? (
            <EmptyState
              size="section"
              icon={SearchX}
              title={t("noneShown")}
              description={t("noneShownHint")}
            />
          ) : (
            <PullRequestsList pulls={shown} all={pulls} />
          )
        }}
      </AsyncContent>
      {creating ? <NewPullRequestDialog onClose={() => setCreating(false)} /> : null}
    </Page>
  )
}

const PullRequestsList = ({
  pulls,
  all,
}: {
  readonly pulls: ReadonlyArray<PullRequest>
  /** With those the filters hide: a stack is read from all of them. */
  readonly all: ReadonlyArray<PullRequest>
}) => {
  const t = useT(PullRequestsMessages)
  return (
    <List
      aria-label={t("pullRequests")}
      items={pulls}
      getKey={({ id }) => id}
      renderRow={(pull) => (
        <Row
          href={pullHref(pull.id)}
          title={pull.title}
          badges={<StageBadge stage={stageOf(pull, all)} />}
          meta={[
            <span key="key" className="inline-flex items-center gap-1.5">
              <SourceMark source={pull.source} />
              {pull.key}
            </span>,
            pull.author.name,
            t("into", { branch: pull.branch, base: pull.base }),
          ]}
          details={<Size additions={pull.additions} deletions={pull.deletions} />}
          trailing={<RelativeTime at={pull.updatedAt} />}
        />
      )}
    />
  )
}
