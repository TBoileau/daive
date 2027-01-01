import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { Comments, TemplateBox, useLoadable, useRun } from "@daive/sdk/web"
import { Diff, IconButton } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useMemo, useState } from "react"
import { PullRequestsMessages } from "../../shared/messages.ts"
import type { PullRequestComment } from "../../shared/pullRequest.ts"
import { AboutComment } from "../Conversation.tsx"
import { client, pullAtom } from "../client.ts"
import { endOfCode } from "../endOfCode.ts"
import { usePullFrame } from "./usePullBox.ts"

/** One comment about code, that code, what was answered, and a field to answer. */
export const Thread = ({
  template,
  inputs: { pull: id, comment: asked },
}: TemplateGiven<{ readonly pull: string; readonly comment: string }>) => {
  const t = useT(PullRequestsMessages)
  const text = useText()
  const read = useLoadable(pullAtom(id))
  const { value } = read
  const frame = usePullFrame({ template, id, pull: value?.pull, read })
  const send = useRun(client.mutation("CommentPullRequest"))
  const [draft, setDraft] = useState("")
  const [picked, setPicked] = useState(asked)
  const comments = value?.live?.comments ?? []
  const firsts = comments.filter(({ where, replyTo }) => where !== null && replyTo === undefined)
  // An answer may be what is asked for: its conversation is shown.
  const first = comments.find((one) => one.id === picked)?.replyTo ?? picked
  const found = firsts.findIndex((one) => one.id === first)
  const at = found === -1 ? firsts.length - 1 : found
  const shown = firsts[at]
  const move = (by: number) => {
    const to = firsts[at + by]
    return to === undefined ? { disabled: true } : { onClick: () => setPicked(to.id) }
  }
  return (
    <TemplateBox
      {...frame}
      isEmpty={() => shown === undefined}
      empty={value?.problem == null ? t("noThread") : text(value.problem)}
      actions={
        firsts.length < 2 ? undefined : (
          <>
            <IconButton size="sm" icon={ChevronLeft} label={t("previous")} {...move(-1)} />
            <IconButton size="sm" icon={ChevronRight} label={t("next")} {...move(1)} />
          </>
        )
      }
    >
      {() =>
        shown === undefined ? null : (
          <div className="flex flex-col gap-4">
            <Code comment={shown} />
            <Comments
              comments={[shown, ...comments.filter(({ replyTo }) => replyTo === shown.id)].map(
                ({ id: key, author, body, at: then, where, verdict }) => ({
                  ...{ id: key, author, body, at: then },
                  about: <AboutComment where={where} verdict={verdict} />,
                }),
              )}
              draft={draft}
              onDraft={(words) => {
                setDraft(words)
                // Another comment may come meanwhile: what is written answers this one.
                setPicked(shown.id)
              }}
              pending={send.pending}
              onSend={async (body) =>
                (await send.run({ payload: { id, body, replyTo: shown.id } })) !== null
              }
            />
          </div>
        )
      }
    </TemplateBox>
  )
}

const Code = ({
  comment: { where, code },
}: {
  readonly comment: Pick<PullRequestComment, "where" | "code">
}) => {
  const t = useT(PullRequestsMessages)
  const hunk = useMemo(() => endOfCode(code), [code])
  return hunk === null ? (
    <p className="text-small text-tertiary">{t("noCode")}</p>
  ) : (
    <Diff path={(where ?? "").replace(/:\d+$/, "")} hunks={[hunk]} numbered fold={false} />
  )
}
