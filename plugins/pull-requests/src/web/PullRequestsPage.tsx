import {
  SourceMark,
  SourceProblems,
  SourcesFreshness,
  useFilters,
  useLoadable,
  useRun,
  useStoreViews,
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
  ViewBar,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { GitPullRequest, Plus, SearchX } from "lucide-react"
import { useMemo, useState } from "react"
import { PullRequestsMessages } from "../shared/messages.ts"
import { pullHref } from "../shared/pullRequest.ts"
import { type Standing, standingIn } from "../shared/rules.ts"
import { pullsStore } from "../shared/store.ts"
import { client, pullsAtom } from "./client.ts"
import { searched, searchIn } from "./filters.ts"
import { Size, StageBadge } from "./look.tsx"
import { NewPullRequestDialog } from "./NewPullRequestDialog.tsx"

export const PullRequestsPage = () => {
  const t = useT(PullRequestsMessages)
  const [{ search }, change] = useFilters(searchIn)
  const [creating, setCreating] = useState(false)
  const { state, value, retry } = useLoadable(pullsAtom)
  const refresh = useRun(client.mutation("RefreshPullRequests"))
  const sources = value?.sources ?? []
  const all = useMemo(() => standingIn(value?.pulls ?? []), [value])
  const { shown: viewed, bar } = useStoreViews(pullsStore, all)
  const shown = searched(viewed, search)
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
            <SearchField
              pageSearch
              className="w-64!"
              value={search}
              onChange={(words) => change({ search: words })}
              placeholder={t("searchPlaceholder")}
            />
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
        {() => (
          <div className="flex flex-col gap-4">
            <ViewBar {...bar} />
            {shown.length === 0 ? (
              <EmptyState
                size="section"
                icon={SearchX}
                title={t("noneShown")}
                description={t("noneShownHint")}
              />
            ) : (
              <PullRequestsList pulls={shown} />
            )}
          </div>
        )}
      </AsyncContent>
      {creating ? <NewPullRequestDialog onClose={() => setCreating(false)} /> : null}
    </Page>
  )
}

const PullRequestsList = ({ pulls }: { readonly pulls: ReadonlyArray<Standing> }) => {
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
          badges={<StageBadge stage={pull.stage} />}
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
