import { Comments, useRun, WorkList } from "@daive/sdk/web"
import { Chip, Section } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT } from "@daive/ui/i18n/react"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { PullRequest, PullRequestComment } from "../shared/pullRequest.ts"
import { itemOf } from "../shared/store.ts"
import { client } from "./client.ts"

/** What a comment is about, and what it decided. */
export const AboutComment = ({ where, verdict }: Pick<PullRequestComment, "where" | "verdict">) => {
  const t = useT(PullRequestsMessages)
  return (
    <>
      {where === null ? null : <Chip mono>{where}</Chip>}
      {verdict === null ? null : (
        <Chip tone={verdict === "approved" ? "success" : "danger"}>{t(`review_${verdict}`)}</Chip>
      )}
    </>
  )
}

/** Its text, what ran on it, and what people say of it. */
export const Conversation = ({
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
          comments?.map(({ where, verdict, code: _code, replyTo: _replyTo, ...said }) => ({
            ...said,
            about: <AboutComment where={where} verdict={verdict} />,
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
