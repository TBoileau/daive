import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import {
  ShowMore,
  SourceMark,
  SourceProblems,
  TemplateBox,
  useFilters,
  useInView,
  useLoadable,
  useStoreViews,
} from "@daive/sdk/web"
import {
  actionIconOf,
  Chip,
  EmptyState,
  List,
  RelativeTime,
  Row,
  SearchField,
  SegmentedControl,
  ViewBar,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { CircleDot, Columns3, List as ListIcon, SearchX } from "lucide-react"
import { useState } from "react"
import { type Issue, issueHref, type Layout } from "../../shared/issue.ts"
import { IssuesMessages } from "../../shared/messages.ts"
import { issuesStore } from "../../shared/store.ts"
import { issuesAtom } from "../client.ts"
import { searched, shownIn, statesIn } from "../filters.ts"
import { IssuesBoard } from "../IssuesBoard.tsx"
import { IssuePriority, IssueStateBadge } from "../look.tsx"
import { NewIssueButton, NewIssueDialog } from "../NewIssueDialog.tsx"

const NONE: ReadonlyArray<Issue> = []

type Given = TemplateGiven<{
  readonly view: string | null
  readonly layout: Layout
  readonly most: number
}>

/** On the page of the issues its views, its filters and its search are in the address. */
export const IssueList = (props: Given) =>
  props.place === "page" ? <WholeList /> : <ListOfView {...props} />

const WholeList = () => {
  const t = useT(IssuesMessages)
  const [{ layout, search }, change] = useFilters(shownIn)
  const { state, value, retry } = useLoadable(issuesAtom)
  const sources = value?.sources ?? []
  const { shown: viewed, bar } = useStoreViews(issuesStore, value?.issues ?? NONE)
  const [creating, setCreating] = useState(false)
  const shown = searched(viewed, search)
  return (
    <>
      <TemplateBox title={t("issues")} state={state} errorTitle={t("unreadable")} onRetry={retry}>
        {({ issues }) =>
          issues.length === 0 ? (
            <>
              <SourceProblems sources={sources} />
              <EmptyState
                icon={CircleDot}
                title={t("none")}
                description={t("noneHint")}
                primary={<NewIssueButton onClick={() => setCreating(true)} />}
              />
            </>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SearchField
                  pageSearch
                  className="w-64!"
                  value={search}
                  onChange={(words) => change({ search: words })}
                  placeholder={t("searchPlaceholder")}
                />
                <SegmentedControl
                  aria-label={t("layout")}
                  value={layout}
                  onChange={(next) => change({ layout: next })}
                  options={[
                    { value: "list", label: t("layout_list"), icon: ListIcon },
                    { value: "board", label: t("layout_board"), icon: Columns3 },
                  ]}
                />
              </div>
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
                // Another view, or another search, starts at its top.
                <ShowMore key={`${bar.view} ${search}`} items={shown}>
                  {(some) => <Rows issues={some} />}
                </ShowMore>
              )}
            </div>
          )
        }
      </TemplateBox>
      {/* Here: the first issues may come while one is written. */}
      {creating ? <NewIssueDialog onClose={() => setCreating(false)} /> : null}
    </>
  )
}

const ListOfView = ({ template, inputs: { view: asked, layout, most } }: Given) => {
  const t = useT(IssuesMessages)
  const text = useText()
  const read = useLoadable(issuesAtom)
  const view = useInView(issuesStore, read.value?.issues ?? NONE, asked)
  const { state, retry } = view.unread ?? read
  const isBoard = layout === "board"
  return (
    <TemplateBox
      title={text(view.name)}
      icon={actionIconOf(template.icon)}
      href={isBoard ? withBoard(view.href) : view.href}
      count={read.value === undefined || view.unread !== null ? undefined : view.shown.length}
      state={state}
      isEmpty={() => view.shown.length === 0}
      empty={view.gone ? t("viewGone") : t("noneInView")}
      errorTitle={t("unreadable")}
      onRetry={retry}
      padding={isBoard ? "md" : "none"}
    >
      {() => {
        const some = view.shown.slice(0, most)
        return isBoard ? (
          <IssuesBoard issues={some} states={statesIn(view.conditions)} />
        ) : (
          <Rows issues={some} plain />
        )
      }}
    </TemplateBox>
  )
}

const withBoard = (href: string) => `${href}${href.includes("?") ? "&" : "?"}layout=board`

const Rows = ({
  issues,
  plain = false,
}: {
  readonly issues: ReadonlyArray<Issue>
  readonly plain?: boolean
}) => {
  const t = useT(IssuesMessages)
  return (
    <List
      variant={plain ? "plain" : undefined}
      aria-label={t("issues")}
      items={issues}
      getKey={({ id }) => id}
      renderRow={(issue) => (
        <Row
          href={issueHref(issue.id)}
          leading={<IssuePriority priority={issue.priority} />}
          title={issue.title}
          titleHint={issue.title}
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
