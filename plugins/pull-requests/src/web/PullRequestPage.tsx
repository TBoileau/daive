import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  Comments,
  RunMenu,
  SourceMark,
  SourceProblems,
  useLoadable,
  useRun,
  WorkList,
} from "@daive/sdk/web"
import {
  AsyncContent,
  Avatar,
  Button,
  Changes,
  Chip,
  DataList,
  EmptyState,
  GroupLabel,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  parsePatch,
  RelativeTime,
  Row,
  Section,
  Tabs,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Atom } from "effect/reactivity"
import {
  CircleAlert,
  CircleCheck,
  ExternalLink,
  FileDiff,
  GitMerge,
  ListChecks,
} from "lucide-react"
import { useMemo, useState } from "react"
import { BLOCK_WORDS } from "../shared/blockWords.ts"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { PullRequestDetails } from "../shared/plugin.ts"
import {
  type ChangedFile,
  type Check,
  type PullRequest,
  type PullRequestComment,
  pullHref,
  titleOf,
} from "../shared/pullRequest.ts"
import { blocksOf, childrenOf, mayReview, stageOf } from "../shared/rules.ts"
import { pullsStore } from "../shared/store.ts"
import { client } from "./client.ts"
import { CheckBadge, Size, StageBadge } from "./look.tsx"
import { MergeDialog } from "./MergeDialog.tsx"
import { ReviewDialog } from "./ReviewDialog.tsx"

const itemOf = ({ id }: PullRequest) => ({ store: pullsStore.id, id })
const pullAtom = Atom.family((id: string) => client.query("ReadPullRequest", { id }))

export const PullRequestPage = ({ params }: PageProps) => {
  const t = useT(PullRequestsMessages)
  const { state, retry } = useLoadable(pullAtom(params.id ?? ""))
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {(read) => <PullRequestView key={read.pull.id} {...read} />}
    </AsyncContent>
  )
}

const PullRequestView = ({ pull, source, stack, live, problem }: PullRequestDetails) => {
  const t = useT(PullRequestsMessages)
  const text = useText()
  const [tab, setTab] = useState("conversation")
  // Here, not in its tab: what is written stays while the changes are read.
  const [draft, setDraft] = useState("")
  const [dialog, setDialog] = useState<"review" | "merge" | null>(null)
  const close = () => setDialog(null)
  const [block] = blocksOf(pull, stack)
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("pullRequests"), href: "/pull-requests" }]}
          title={pull.title}
          documentTitle={titleOf(pull)}
          description={
            <span className="inline-flex items-center gap-1.5">
              <SourceMark source={pull.source} />
              {pull.key}, {t("into", { branch: pull.branch, base: pull.base })}
            </span>
          }
          status={<StageBadge stage={stageOf(pull, stack)} />}
          actions={
            <>
              <Button href={pull.url} target="_blank" iconEnd={ExternalLink}>
                {t("openIn", { source: text(source) })}
              </Button>
              <RunMenu variant="secondary" item={{ ...itemOf(pull), title: titleOf(pull) }} />
              {pull.state !== "open" ? null : (
                <>
                  {!mayReview(pull) ? null : (
                    <Button onClick={() => setDialog("review")}>{t("review")}</Button>
                  )}
                  <Button
                    variant="primary"
                    icon={GitMerge}
                    disabledReason={block === undefined ? undefined : t(BLOCK_WORDS[block])}
                    onClick={() => setDialog("merge")}
                  >
                    {t("merge")}
                  </Button>
                </>
              )}
            </>
          }
          toolbar={
            <Tabs
              value={tab}
              onChange={setTab}
              aria-label={pull.title}
              items={[
                { value: "conversation", label: t("conversation"), count: live?.comments.length },
                { value: "changes", label: t("changes"), count: live?.files.length },
                { value: "checks", label: t("checks"), count: pull.checks.length },
              ]}
            />
          }
        />
      }
      // Code takes the whole width: what blocks it is said by the button that merges.
      aside={tab === "changes" ? undefined : <Details pull={pull} stack={stack} />}
    >
      <SourceProblems sources={[{ id: pull.source, name: source, problem, readAt: null }]} />
      {tab === "checks" ? <Checks checks={pull.checks} /> : null}
      {tab === "changes" && live !== null ? <ChangedFiles files={live.files} /> : null}
      {tab === "conversation" ? (
        <Conversation
          pull={pull}
          comments={live?.comments ?? null}
          draft={draft}
          onDraft={setDraft}
        />
      ) : null}
      {dialog === "review" ? <ReviewDialog pull={pull} onClose={close} /> : null}
      {dialog === "merge" ? (
        <MergeDialog pull={pull} stacked={childrenOf(pull, stack)} onClose={close} />
      ) : null}
    </Page>
  )
}

const Conversation = ({
  pull,
  comments,
  draft,
  onDraft,
}: {
  readonly pull: PullRequest
  readonly comments: ReadonlyArray<PullRequestComment> | null
  readonly draft: string
  readonly onDraft: (draft: string) => void
}) => {
  const t = useT(PullRequestsMessages)
  const comment = useRun(client.mutation("CommentPullRequest"))
  return (
    <div className="flex flex-col gap-6">
      {pull.body.trim() === "" ? (
        <p className="text-body text-tertiary">{t("noBody")}</p>
      ) : (
        <Markdown source={pull.body} variant="docs" />
      )}
      <Section title={t("ran")}>
        <WorkList of={{ item: itemOf(pull) }} aria-label={t("ran")} />
      </Section>
      <Comments
        comments={
          comments?.map(({ where, verdict, ...said }) => ({
            ...said,
            about: (
              <>
                {where === null ? null : <Chip mono>{where}</Chip>}
                {verdict === null ? null : (
                  <Chip tone={verdict === "approved" ? "success" : "danger"}>
                    {t(verdict === "approved" ? "verdictApproved" : "verdictChanges")}
                  </Chip>
                )}
              </>
            ),
          })) ?? null
        }
        draft={draft}
        onDraft={onDraft}
        pending={comment.pending}
        onSend={async (body) => (await comment.run({ payload: { id: pull.id, body } })) !== null}
      />
    </div>
  )
}

const ChangedFiles = ({ files }: { readonly files: ReadonlyArray<ChangedFile> }) => {
  const t = useT(PullRequestsMessages)
  const noPatch = t("noPatch")
  const shown = useMemo(
    () =>
      files.map(({ patch, ...file }) => ({
        ...file,
        hunks: patch === null ? [] : parsePatch(patch),
        truncated: patch === null ? noPatch : undefined,
      })),
    [files, noPatch],
  )
  return files.length === 0 ? (
    <EmptyState size="section" icon={FileDiff} description={t("noChanges")} />
  ) : (
    <Changes aria-label={t("changes")} files={shown} />
  )
}

const Checks = ({ checks }: { readonly checks: ReadonlyArray<Check> }) => {
  const t = useT(PullRequestsMessages)
  return checks.length === 0 ? (
    <EmptyState size="section" icon={ListChecks} description={t("noChecks")} />
  ) : (
    <List
      aria-label={t("checks")}
      items={checks}
      getKey={({ name }) => name}
      renderRow={({ name, state, url }) => (
        <Row
          title={name}
          badges={<CheckBadge state={state} />}
          {...(url === null ? {} : { href: url, chevron: "external" as const })}
        />
      )}
    />
  )
}

/** What blocks it, the stack it is in, and its facts. */
const Details = ({
  pull,
  stack,
}: {
  readonly pull: PullRequest
  readonly stack: ReadonlyArray<PullRequest>
}) => {
  const t = useT(PullRequestsMessages)
  const blocks = blocksOf(pull, stack)
  return (
    <>
      {pull.state !== "open" ? null : (
        <div className="flex flex-col gap-3">
          <GroupLabel>{t("blocked")}</GroupLabel>
          <ul className="flex flex-col gap-2 text-body text-secondary">
            {blocks.length === 0 ? (
              <li className="flex gap-2">
                <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                {t("nothingBlocks")}
              </li>
            ) : (
              blocks.map((block) => (
                <li key={block} className="flex gap-2">
                  <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                  {t(BLOCK_WORDS[block])}
                </li>
              ))
            )}
          </ul>
        </div>
      )}
      {stack.length < 2 ? null : (
        <div className="flex flex-col gap-3">
          <GroupLabel>{t("stack")}</GroupLabel>
          <List
            aria-label={t("stack")}
            items={stack}
            getKey={({ id }) => id}
            renderRow={(one) => (
              <Row
                density="single"
                href={pullHref(one.id)}
                current={one.id === pull.id}
                title={one.title}
                meta={one.key}
              />
            )}
          />
        </div>
      )}
      <div className="flex flex-col gap-3">
        <GroupLabel>{t("details")}</GroupLabel>
        <DataList
          layout="stacked"
          items={[
            {
              key: t("author"),
              value: (
                <span className="flex items-center gap-2">
                  <Avatar
                    size="sm"
                    name={pull.author.name}
                    src={pull.author.avatar ?? undefined}
                    labelled={false}
                  />
                  {pull.author.name}
                </span>
              ),
            },
            {
              key: t("changes"),
              value: <Size additions={pull.additions} deletions={pull.deletions} />,
            },
            { key: t("created"), value: <RelativeTime at={pull.createdAt} /> },
            { key: t("updated"), value: <RelativeTime at={pull.updatedAt} /> },
          ]}
        />
      </div>
    </>
  )
}
