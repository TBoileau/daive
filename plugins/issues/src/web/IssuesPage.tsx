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
  Select,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { CircleDot, Columns3, List as ListIcon, Plus, SearchX } from "lucide-react"
import { useState } from "react"
import type { Issue } from "../shared/issue.ts"
import { issueHref } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { client, issuesAtom } from "./client.ts"
import { filtered, filtersIn } from "./filters.ts"
import { IssuesBoard } from "./IssuesBoard.tsx"
import { IssuePriority, IssueStateBadge } from "./look.tsx"
import { NewIssueDialog } from "./NewIssueDialog.tsx"

/** All the sources, in a list whose options cannot be empty. */
const EVERY = "*"

export const IssuesPage = () => {
  const t = useT(IssuesMessages)
  const text = useText()
  const [filters, change] = useFilters(filtersIn)
  const [creating, setCreating] = useState(false)
  const { state, value, retry } = useLoadable(issuesAtom)
  const refresh = useRun(client.mutation("RefreshIssues"))
  const sources = value?.sources ?? []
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
                value={filters.search}
                onChange={(search) => change({ search })}
                placeholder={t("searchPlaceholder")}
              />
              <SegmentedControl
                aria-label={t("show")}
                value={filters.show}
                onChange={(show) => change({ show })}
                options={[
                  { value: "mine", label: t("showMine") },
                  { value: "open", label: t("showOpen") },
                  { value: "all", label: t("showAll") },
                ]}
              />
              {sources.length < 2 ? null : (
                <Select
                  aria-label={t("source")}
                  value={filters.source || EVERY}
                  onChange={(source) => change({ source: source === EVERY ? "" : source })}
                  options={[
                    { value: EVERY, label: t("everySource") },
                    ...sources.map(({ id, name }) => ({ value: id, label: text(name) })),
                  ]}
                />
              )}
              <SegmentedControl
                className="ml-auto"
                aria-label={t("view")}
                value={filters.view}
                onChange={(view) => change({ view })}
                options={[
                  { value: "list", label: t("viewList"), icon: ListIcon },
                  { value: "board", label: t("viewBoard"), icon: Columns3 },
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
        {({ issues }) => {
          const shown = filtered(issues, filters)
          return (
            <div className="flex flex-col gap-4">
              <SourceProblems sources={sources} />
              {shown.length === 0 ? (
                <EmptyState
                  size="section"
                  icon={SearchX}
                  title={t("noMatch")}
                  description={t("noMatchHint")}
                />
              ) : filters.view === "board" ? (
                <IssuesBoard issues={shown} closed={filters.show === "all"} />
              ) : (
                <IssuesList issues={shown} />
              )}
            </div>
          )
        }}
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
