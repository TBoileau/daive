import { navigate, useLoadable, useRun } from "@daive/sdk/web"
import { Button, Dialog, Field, Form, Input, Select, Switch, Textarea } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Plus } from "lucide-react"
import { useState } from "react"
import type { IssueDraft, Priority } from "../shared/issue.ts"
import { issueHref } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { client, targetsAtom } from "./client.ts"
import { usePriorityOptions } from "./look.tsx"

export const NewIssueButton = ({ onClick }: { readonly onClick: () => void }) => {
  const t = useT(IssuesMessages)
  return (
    <Button variant="primary" icon={Plus} onClick={onClick}>
      {t("newIssue")}
    </Button>
  )
}

export const EMPTY: IssueDraft = { title: "", body: "", priority: 0, mine: true }

/** Writes an issue down, then opens it. */
export const NewIssueDialog = ({ onClose }: { readonly onClose: () => void }) => {
  const t = useT(IssuesMessages)
  const priorities = usePriorityOptions()
  const { value } = useLoadable(targetsAtom)
  const create = useRun(client.mutation("CreateIssue"))
  const [draft, setDraft] = useState(EMPTY)
  const [picked, setPicked] = useState<string | null>(null)
  const { targets, chosen } = value ?? { targets: [], chosen: "" }
  const target = targets.find(({ id }) => id === (picked ?? chosen))
  const change = (part: Partial<IssueDraft>) => setDraft((all) => ({ ...all, ...part }))
  const submit = async () => {
    if (target === undefined || draft.title.trim() === "") return
    const created = await create.run({ payload: { target: target.id, draft } })
    if (created === null) return
    onClose()
    navigate(issueHref(created.value.id))
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      size="lg"
      title={t("newIssue")}
      dirty={draft.title !== "" || draft.body !== ""}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={create.pending}
            disabled={target === undefined || draft.title.trim() === ""}
            onClick={submit}
          >
            {t("create")}
          </Button>
        </>
      }
    >
      <Form onSubmit={submit} aria-label={t("newIssue")}>
        <Field label={t("title")} required>
          {(ids) => (
            <Input
              id={ids.id}
              aria-describedby={ids.describedBy}
              autoFocus
              value={draft.title}
              onChange={(event) => change({ title: event.target.value })}
            />
          )}
        </Field>
        <Field label={t("body")}>
          {(ids) => (
            <Textarea
              id={ids.id}
              aria-describedby={ids.describedBy}
              autosize={{ minRows: 5, maxRows: 14 }}
              value={draft.body}
              onChange={(event) => change({ body: event.target.value })}
            />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("createIn")}>
            {(ids) => (
              <Select
                id={ids.id}
                aria-describedby={ids.describedBy}
                className="w-full"
                value={target?.id ?? null}
                onChange={setPicked}
                options={targets.map(({ id, name }) => ({ value: id, label: name }))}
              />
            )}
          </Field>
          {target?.priorities ? (
            <Field label={t("priority")}>
              {(ids) => (
                <Select
                  id={ids.id}
                  aria-describedby={ids.describedBy}
                  className="w-full"
                  value={String(draft.priority)}
                  onChange={(value) => change({ priority: Number(value) as Priority })}
                  options={priorities}
                />
              )}
            </Field>
          ) : null}
        </div>
        <Field label={t("toMe")} layout="inline">
          {(ids) => (
            <Switch
              id={ids.id}
              label={t("toMe")}
              labelHidden
              checked={draft.mine}
              onChange={(mine) => change({ mine })}
            />
          )}
        </Field>
      </Form>
    </Dialog>
  )
}
