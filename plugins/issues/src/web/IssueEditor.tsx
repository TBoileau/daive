import { Banner, Button, Field, Form, Input, Textarea } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import type { Issue, IssuePatch } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"

/** Its title and its text, until they are saved. */
export const IssueEditor = ({
  issue,
  pending,
  onCancel,
  onSave,
}: {
  readonly issue: Issue
  readonly pending: boolean
  readonly onCancel: () => void
  readonly onSave: (patch: IssuePatch) => void
}) => {
  const t = useT(IssuesMessages)
  const [title, setTitle] = useState(issue.title)
  const [body, setBody] = useState(issue.body)
  // What it was when I opened it: only what I changed is sent, others may have changed the rest.
  const [opened] = useState(issue)
  const change: IssuePatch = {
    ...(title === opened.title ? {} : { title }),
    ...(body === opened.body ? {} : { body }),
  }
  const overwrites =
    (change.title !== undefined && issue.title !== opened.title) ||
    (change.body !== undefined && issue.body !== opened.body)
  return (
    <Form onSubmit={() => onSave(change)} aria-label={t("edit")}>
      {overwrites ? <Banner tone="warning">{t("overwrites")}</Banner> : null}
      <Field label={t("title")} required>
        {(ids) => (
          <Input
            id={ids.id}
            aria-describedby={ids.describedBy}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        )}
      </Field>
      <Field label={t("body")}>
        {(ids) => (
          <Textarea
            id={ids.id}
            aria-describedby={ids.describedBy}
            autosize={{ minRows: 8 }}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        )}
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>{t("cancel")}</Button>
        <Button type="submit" variant="primary" pending={pending} disabled={title.trim() === ""}>
          {t("save")}
        </Button>
      </div>
    </Form>
  )
}
