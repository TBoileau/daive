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
import { actionIconOf, EmptyState, List, RelativeTime, Row, SearchField, ViewBar } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { GitPullRequest, SearchX } from "lucide-react"
import { useMemo } from "react"
import { PullRequestsMessages } from "../../shared/messages.ts"
import { pullHref } from "../../shared/pullRequest.ts"
import { type Standing, standingIn } from "../../shared/rules.ts"
import { pullsStore } from "../../shared/store.ts"
import { pullsAtom } from "../client.ts"
import { searched, searchIn } from "../filters.ts"
import { Size, StageBadge } from "../look.tsx"

type Given = TemplateGiven<{ readonly view: string | null; readonly most: number }>

/** On the page of the pull requests its views, its filters and its search are in the address. */
export const PullList = (props: Given) =>
  props.place === "page" ? <WholeList /> : <ListOfView {...props} />

const useStanding = () => {
  const read = useLoadable(pullsAtom)
  return { ...read, all: useMemo(() => standingIn(read.value?.pulls ?? []), [read.value]) }
}

const WholeList = () => {
  const t = useT(PullRequestsMessages)
  const [{ search }, change] = useFilters(searchIn)
  const { state, retry, all } = useStanding()
  const { shown: viewed, bar } = useStoreViews(pullsStore, all)
  const shown = searched(viewed, search)
  return (
    <TemplateBox
      title={t("pullRequests")}
      state={state}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {({ pulls, sources }) => (
        <div className="flex flex-col gap-4">
          <SourceProblems sources={sources} />
          {pulls.length === 0 ? (
            <EmptyState icon={GitPullRequest} title={t("none")} description={t("noneHint")} />
          ) : (
            <>
              <SearchField
                pageSearch
                className="w-64!"
                value={search}
                onChange={(words) => change({ search: words })}
                placeholder={t("searchPlaceholder")}
              />
              <ViewBar {...bar} />
              {shown.length === 0 ? (
                <EmptyState
                  size="section"
                  icon={SearchX}
                  title={t("noneShown")}
                  description={t("noneShownHint")}
                />
              ) : (
                // Another view, or another search, starts at its top.
                <ShowMore key={`${bar.view} ${search}`} items={shown}>
                  {(some) => <Rows pulls={some} />}
                </ShowMore>
              )}
            </>
          )}
        </div>
      )}
    </TemplateBox>
  )
}

const ListOfView = ({ template, inputs: { view: asked, most } }: Given) => {
  const t = useT(PullRequestsMessages)
  const text = useText()
  const read = useStanding()
  const view = useInView(pullsStore, read.all, asked)
  const { state, retry } = view.unread ?? read
  return (
    <TemplateBox
      title={asked === null ? t("pullRequests") : `${t("pullRequests")}: ${text(view.name)}`}
      icon={actionIconOf(template.icon)}
      href={view.href}
      count={read.value === undefined || view.unread !== null ? undefined : view.shown.length}
      state={state}
      isEmpty={() => view.shown.length === 0}
      empty={view.gone ? t("viewGone") : t("noneShown")}
      errorTitle={t("unreadable")}
      onRetry={retry}
      padding="none"
    >
      {() => <Rows pulls={view.shown.slice(0, most)} plain />}
    </TemplateBox>
  )
}

const Rows = ({
  pulls,
  plain = false,
}: {
  readonly pulls: ReadonlyArray<Standing>
  readonly plain?: boolean
}) => {
  const t = useT(PullRequestsMessages)
  return (
    <List
      variant={plain ? "plain" : undefined}
      aria-label={t("pullRequests")}
      items={pulls}
      getKey={({ id }) => id}
      renderRow={(pull) => (
        <Row
          href={pullHref(pull.id)}
          title={pull.title}
          titleHint={pull.title}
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
