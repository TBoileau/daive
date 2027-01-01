import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { TemplateBox, useLoadable, useRun } from "@daive/sdk/web"
import { actionIconOf, Button, Form, Input, toast } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useState } from "react"
import { issueHref } from "../../shared/issue.ts"
import { IssuesMessages } from "../../shared/messages.ts"
import { client, targetsAtom } from "../client.ts"
import { EMPTY } from "../NewIssueDialog.tsx"

/** One line to type, which becomes an issue where new ones go. */
export const QuickNote = ({ template }: TemplateGiven<unknown>) => {
  const t = useT(IssuesMessages)
  const text = useText()
  const { state, retry } = useLoadable(targetsAtom)
  const create = useRun(client.mutation("CreateIssue"))
  const [title, setTitle] = useState("")
  const write = async (target: string) => {
    if (title.trim() === "" || create.pending) return
    const draft = { ...EMPTY, title: title.trim() }
    const done = await create.run({ payload: { target, draft } })
    if (done === null) return
    // What was typed meanwhile is the next one.
    setTitle((now) => (now === title ? "" : now))
    const { id, key } = done.value
    toast({ tone: "success", title: t("noted", { key }), href: issueHref(id) })
  }
  return (
    <TemplateBox
      title={text(template.name)}
      icon={actionIconOf(template.icon)}
      state={state}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {({ targets, chosen }) => (
        <Form onSubmit={() => void write(chosen)} width="full" aria-label={text(template.name)}>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Input
                className="min-w-0 flex-1"
                aria-label={t("whatToDo")}
                placeholder={t("whatToDo")}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
              <Button
                type="submit"
                variant="primary"
                pending={create.pending}
                disabled={title.trim() === ""}
              >
                {t("create")}
              </Button>
            </div>
            <p className="text-small text-tertiary">
              {t("goesTo", { target: targets.find(({ id }) => id === chosen)?.name ?? chosen })}
            </p>
          </div>
        </Form>
      )}
    </TemplateBox>
  )
}
