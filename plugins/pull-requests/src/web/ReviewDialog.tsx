import { useRun } from "@daive/sdk/web"
import { Button, Dialog, Field, Form, SegmentedControl, Textarea } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { PullRequest, Verdict } from "../shared/pullRequest.ts"
import { needsWords } from "../shared/rules.ts"
import { client } from "./client.ts"

export const ReviewDialog = ({
  pull: { id, key },
  onClose,
}: {
  readonly pull: PullRequest
  readonly onClose: () => void
}) => {
  const t = useT(PullRequestsMessages)
  const review = useRun(client.mutation("ReviewPullRequest"))
  const [verdict, setVerdict] = useState<Verdict>("approve")
  const [body, setBody] = useState("")
  const ready = !needsWords(verdict) || body.trim() !== ""
  const submit = async () => {
    if (ready && (await review.run({ payload: { id, verdict, body } })) !== null) onClose()
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t("reviewTitle", { key })}
      dirty={body !== ""}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button variant="primary" pending={review.pending} disabled={!ready} onClick={submit}>
            {t("send")}
          </Button>
        </>
      }
    >
      <Form onSubmit={submit} width="full" aria-label={t("review")}>
        <SegmentedControl
          fill
          aria-label={t("verdict")}
          value={verdict}
          onChange={setVerdict}
          options={[
            { value: "approve", label: t("approve") },
            { value: "changes", label: t("askChanges") },
            { value: "comment", label: t("onlyComment") },
          ]}
        />
        <Field label={t("reviewBody")} required={needsWords(verdict)}>
          {(ids) => (
            <Textarea
              id={ids.id}
              autosize={{ minRows: 5, maxRows: 14 }}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          )}
        </Field>
      </Form>
    </Dialog>
  )
}
