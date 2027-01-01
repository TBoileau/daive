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
  Chip,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
  SearchField,
  SegmentedControl,
  ViewBar,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { CircleDot, Columns3, List as ListIcon, Plus, SearchX } from "lucide-react"
import { useState } from "react"
import type { Issue } from "../shared/issue.ts"
import { issueHref } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { issuesStore } from "../shared/store.ts"
import { client, issuesAtom } from "./client.ts"
import { searched, shownIn, statesIn } from "./filters.ts"
import { IssuesBoard } from "./IssuesBoard.tsx"
import { IssuePriority, IssueStateBadge } from "./look.tsx"
import { NewIssueDialog } from "./NewIssueDialog.tsx"

const NONE: ReadonlyArray<Issue> = []

export const IssuesPage = () => {
  const t = useT(IssuesMessages)
  const [{ layout, search }, change] = useFilters(shownIn)
  const [creating, setCreating] = useState(false)
  const { state, value, retry } = useLoadable(issuesAtom)
  const refresh = useRun(client.mutation("RefreshIssues"))
  const sources = value?.sources ?? []
  const { shown: viewed, bar } = useStoreViews(issuesStore, value?.issues ?? NONE)
  const shown = searched(viewed, search)
  const create = (
    <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
      {t("newIssue")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("issues")}
          documentTitle={t("issues")}
          actions={
            <>
              <SourcesFreshness
                sources={sources}
                pending={refresh.pending}
                onRefresh={() => void refresh.run({ payload: undefined })}
              />
              {create}
            </>
          }
          toolbar={
            <>
              <SearchField
                pageSearch
                className="w-64!"
                value={search}
                onChange={(words) => change({ search: words })}
                placeholder={t("searchPlaceholder")}
              />
              <SegmentedControl
                className="ml-auto"
                aria-label={t("layout")}
                value={layout}
                onChange={(next) => change({ layout: next })}
                options={[
                  { value: "list", label: t("layoutList"), icon: ListIcon },
                  { value: "board", label: t("layoutBoard"), icon: Columns3 },
                ]}
              />
            </>
          }
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("unreadable")}
        onRetry={retry}
        isEmpty={({ issues }) => issues.length === 0}
        empty={
          <>
            <SourceProblems sources={sources} />
            <EmptyState
              icon={CircleDot}
              title={t("none")}
              description={t("noneHint")}
              primary={create}
            />
          </>
        }
      >
        {() => (
          <div className="flex flex-col gap-4">
            <ViewBar {...bar} />
            <SourceProblems sources={sources} />
            {shown.length === 0 ? (
              <EmptyState
                size="section"
                icon={SearchX}
                title={t("noMatch")}
                description={t("noMatchHint")}
              />
            ) : layout === "board" ? (
              <IssuesBoard issues={shown} states={statesIn(bar.conditions)} />
            ) : (
              <IssuesList issues={shown} />
            )}
          </div>
        )}
      </AsyncContent>
      <NewIssueDialog open={creating} onOpenChange={setCreating} />
    </Page>
  )
}

const IssuesList = ({ issues }: { readonly issues: ReadonlyArray<Issue> }) => {
  const t = useT(IssuesMessages)
  return (
    <List
      aria-label={t("issues")}
      items={issues}
      getKey={({ id }) => id}
      renderRow={(issue) => (
        <Row
          href={issueHref(issue.id)}
          leading={<IssuePriority priority={issue.priority} />}
          title={issue.title}
          badges={<IssueStateBadge state={issue.state} />}
          meta={[
            <span key="key" className="inline-flex items-center gap-1.5 tabular-nums">
              <SourceMark source={issue.source} />
              {issue.key}
            </span>,
            ...(issue.assignee === null ? [] : [issue.assignee.name]),
            ...issue.labels.map((label) => <Chip key={`label:${label}`}>{label}</Chip>),
          ]}
          trailing={<RelativeTime at={issue.updatedAt} />}
        />
      )}
    />
  )
}
