import type { PageProps } from "@daive/sdk/contracts/ui"
import { Comments, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Avatar,
  Banner,
  Button,
  Chip,
  DataList,
  Diff,
  EmptyState,
  GroupLabel,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  parsePatch,
  RelativeTime,
  Row,
  Tabs,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Atom } from "effect/reactivity"
import { CircleAlert, CircleCheck, ExternalLink, GitMerge, ListChecks } from "lucide-react"
import { useState } from "react"
import { BLOCK_WORDS } from "../shared/blockWords.ts"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { ChangedFile, Check, PullRequest, PullRequestComment } from "../shared/pullRequest.ts"
import { blocksOf, childrenOf, stageOf } from "../shared/rules.ts"
import { client, pullHref } from "./client.ts"
import { CheckBadge, Size, StageBadge } from "./look.tsx"
import { MergeDialog } from "./MergeDialog.tsx"
import { ReviewDialog } from "./ReviewDialog.tsx"

const pullAtom = Atom.family((id: string) => client.query("ReadPullRequest", { id }))

export const PullRequestPage = ({ params }: PageProps) => {
  const t = useT(PullRequestsMessages)
  const text = useText()
  const { state, retry } = useLoadable(pullAtom(params.id ?? ""))
  const [dialog, setDialog] = useState<"review" | "merge" | null>(null)
  const close = () => setDialog(null)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {({ pull, source, stack, live, problem }) => {
        const [block] = blocksOf(pull, stack)
        return (
          <Page
            header={
              <PageHeader
                size="detail"
                breadcrumb={[{ label: t("pullRequests"), href: "/pull-requests" }]}
                title={pull.title}
                documentTitle={`${pull.key} ${pull.title}`}
                description={`${pull.key}, ${t("into", { branch: pull.branch, base: pull.base })}`}
                status={<StageBadge stage={stageOf(pull, stack)} />}
                actions={
                  <>
                    <Button href={pull.url} target="_blank" iconEnd={ExternalLink}>
                      {t("openIn", { source: text(source) })}
                    </Button>
                    {pull.state !== "open" ? null : (
                      <>
                        {pull.mine ? null : (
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
              />
            }
            aside={<Details pull={pull} stack={stack} />}
          >
            {problem === null ? null : (
              <Banner tone="warning">
                {t("sourceFails", { source: text(source), reason: text(problem) })}
              </Banner>
            )}
            <PullRequestTabs pull={pull} live={live} />
            {dialog === "review" ? <ReviewDialog pull={pull} onClose={close} /> : null}
            {dialog === "merge" ? (
              <MergeDialog pull={pull} stacked={childrenOf(pull, stack)} onClose={close} />
            ) : null}
          </Page>
        )
      }}
    </AsyncContent>
  )
}

const PullRequestTabs = ({
  pull,
  live,
}: {
  readonly pull: PullRequest
  readonly live: {
    readonly comments: ReadonlyArray<PullRequestComment>
    readonly files: ReadonlyArray<ChangedFile>
  } | null
}) => {
  const t = useT(PullRequestsMessages)
  const comment = useRun(client.mutation("CommentPullRequest"))
  const [tab, setTab] = useState("conversation")
  const [draft, setDraft] = useState("")
  return (
    <div className="flex flex-col gap-6">
      <Tabs
        value={tab}
        onChange={setTab}
        aria-label={pull.title}
        items={[
          { value: "conversation", label: t("conversation"), count: live?.comments.length },
          { value: "files", label: t("files"), count: live?.files.length },
          { value: "checks", label: t("checks"), count: pull.checks.length },
        ]}
      />
      {tab === "checks" ? <Checks checks={pull.checks} /> : null}
      {tab === "files" ? live?.files.map((file) => <FileDiff key={file.path} file={file} />) : null}
      {tab === "conversation" ? (
        <>
          {pull.body.trim() === "" ? (
            <p className="text-body text-tertiary">{t("noBody")}</p>
          ) : (
            <Markdown source={pull.body} variant="docs" />
          )}
          <Comments
            comments={
              live?.comments.map(({ where, verdict, ...said }) => ({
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
            onDraft={setDraft}
            pending={comment.pending}
            onSend={async (body) =>
              (await comment.run({ payload: { id: pull.id, body } })) !== null
            }
          />
        </>
      ) : null}
    </div>
  )
}

const FileDiff = ({ file: { path, patch } }: { readonly file: ChangedFile }) => {
  const t = useT(PullRequestsMessages)
  return (
    <Diff
      path={path}
      hunks={patch === null ? [] : parsePatch(patch)}
      truncated={patch === null ? t("noPatch") : undefined}
    />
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
