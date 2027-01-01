import {
  Beside,
  Comments,
  RunMenu,
  SourceProblems,
  TemplateBox,
  useRun,
  WorkList,
} from "@daive/sdk/web"
import { Button, Section } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT } from "@daive/ui/i18n/react"
import { Pencil } from "lucide-react"
import { useState } from "react"
import { type IssuePatch, titleOf } from "../../shared/issue.ts"
import { IssuesMessages } from "../../shared/messages.ts"
import { itemOf } from "../../shared/store.ts"
import { client } from "../client.ts"
import { Details } from "../Details.tsx"
import { IssueEditor } from "../IssueEditor.tsx"
import { type OfIssue, useIssueBox } from "./useIssueBox.ts"

/** All of an issue, changed in place. */
export const IssueDetail = (props: OfIssue) => {
  const t = useT(IssuesMessages)
  const id = props.inputs.issue
  const box = useIssueBox(props)
  const update = useRun(client.mutation("UpdateIssue"))
  const comment = useRun(client.mutation("CommentIssue"))
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState("")
  const patch = (change: IssuePatch) => update.run({ payload: { id, patch: change } })
  const { issue: read } = box
  return (
    <TemplateBox
      {...box}
      actions={
        read === undefined || editing ? undefined : (
          <>
            <Button icon={Pencil} size="sm" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
            {/* The header of its page has it. */}
            {props.place === "page" ? null : (
              <RunMenu size="sm" item={{ ...itemOf(read), title: titleOf(read) }} />
            )}
          </>
        )
      }
    >
      {({ issue, source, live, problem }) => (
        <Beside
          place={props.place}
          aside={<Details issue={issue} target={live?.target ?? null} onChange={patch} />}
        >
          <SourceProblems sources={[{ id: issue.source, name: source, problem, readAt: null }]} />
          {editing ? (
            <IssueEditor
              issue={issue}
              pending={update.pending}
              onCancel={() => setEditing(false)}
              onSave={async (change) => {
                if ((await patch(change)) !== null) setEditing(false)
              }}
            />
          ) : issue.body.trim() === "" ? (
            <p className="text-body text-tertiary">{t("noBody")}</p>
          ) : (
            <Markdown source={issue.body} variant="docs" />
          )}
          <Section title={t("ran")}>
            <WorkList of={{ item: itemOf(issue) }} aria-label={t("ran")} />
          </Section>
          <Comments
            comments={live?.comments ?? null}
            draft={draft}
            onDraft={setDraft}
            pending={comment.pending}
            onSend={async (body) => (await comment.run({ payload: { id, body } })) !== null}
          />
        </Beside>
      )}
    </TemplateBox>
  )
}
