import { Beside, SourceProblems, TemplateBox, useLoadable } from "@daive/sdk/web"
import { Tabs } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import { PullRequestsMessages } from "../../shared/messages.ts"
import { ChangedFiles } from "../ChangedFiles.tsx"
import { ChecksView } from "../ChecksView.tsx"
import { Conversation } from "../Conversation.tsx"
import { pullAtom } from "../client.ts"
import { Details } from "../Details.tsx"
import { PullButtons, RerunButton } from "../PullButtons.tsx"
import { type OfPull, usePullFrame } from "./usePullBox.ts"

/** All of a pull request. */
export const PullDetail = ({ template, place, inputs: { pull: id } }: OfPull) => {
  const t = useT(PullRequestsMessages)
  const read = useLoadable(pullAtom(id))
  const { value } = read
  const frame = usePullFrame({ template, id, pull: value?.pull, read })
  const [tab, setTab] = useState("conversation")
  // Here, not in its tab: what is written stays while the changes are read.
  const [draft, setDraft] = useState("")
  return (
    <TemplateBox
      {...frame}
      actions={
        // The header of its page has them.
        value === undefined || place === "page" ? undefined : (
          <PullButtons size="sm" pull={value.pull} all={value.stack} />
        )
      }
    >
      {({ pull, source, stack, live, problem }) => {
        const problems = (
          <SourceProblems sources={[{ id: pull.source, name: source, problem, readAt: null }]} />
        )
        return (
          <div className="flex flex-col gap-6">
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
            {tab === "changes" ? (
              // Code takes the whole width: what blocks it is said by the button that merges.
              <>
                {problems}
                {live === null ? null : <ChangedFiles files={live.files} />}
              </>
            ) : (
              <Beside place={place} aside={<Details pull={pull} stack={stack} />}>
                {problems}
                {tab === "checks" ? (
                  <>
                    <div className="flex justify-end empty:hidden">
                      <RerunButton pull={pull} />
                    </div>
                    <ChecksView pull={pull} />
                  </>
                ) : (
                  <Conversation
                    pull={pull}
                    comments={live?.comments ?? null}
                    draft={draft}
                    onDraft={setDraft}
                  />
                )}
              </Beside>
            )}
          </div>
        )
      }}
    </TemplateBox>
  )
}
