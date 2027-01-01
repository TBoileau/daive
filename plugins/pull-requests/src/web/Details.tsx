import { Avatar, DataList, GroupLabel, List, RelativeTime, Row } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { CircleAlert, CircleCheck } from "lucide-react"
import { BLOCK_WORDS } from "../shared/blockWords.ts"
import { PullRequestsMessages } from "../shared/messages.ts"
import { type PullRequest, pullHref } from "../shared/pullRequest.ts"
import { blocksOf, stageOf } from "../shared/rules.ts"
import { Size, StageBadge } from "./look.tsx"

/** What keeps it from being merged; nothing once it is over. */
export const Blocks = ({
  pull,
  all,
}: {
  readonly pull: PullRequest
  readonly all: ReadonlyArray<PullRequest>
}) => {
  const t = useT(PullRequestsMessages)
  const blocks = blocksOf(pull, all)
  return pull.state !== "open" ? null : (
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
  )
}

/** Those stacked on each other, with the state of each. */
export const StackList = ({
  stack,
  current,
  plain = false,
}: {
  readonly stack: ReadonlyArray<PullRequest>
  readonly current: string
  readonly plain?: boolean
}) => {
  const t = useT(PullRequestsMessages)
  return (
    <List
      variant={plain ? "plain" : undefined}
      aria-label={t("stack")}
      items={stack}
      getKey={({ id }) => id}
      renderRow={(one) => (
        <Row
          href={pullHref(one.id)}
          current={one.id === current}
          title={one.title}
          titleHint={one.title}
          meta={one.key}
          badges={<StageBadge stage={stageOf(one, stack)} />}
        />
      )}
    />
  )
}

/** What blocks it, the stack it is in, and its facts. */
export const Details = ({
  pull,
  stack,
}: {
  readonly pull: PullRequest
  readonly stack: ReadonlyArray<PullRequest>
}) => {
  const t = useT(PullRequestsMessages)
  return (
    <>
      <Blocks pull={pull} all={stack} />
      {stack.length < 2 ? null : (
        <div className="flex flex-col gap-3">
          <GroupLabel>{t("stack")}</GroupLabel>
          <StackList stack={stack} current={pull.id} />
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
