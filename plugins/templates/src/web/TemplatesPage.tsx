import { FileProblems, navigate, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  Dialog,
  EmptyState,
  Field,
  Form,
  Input,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
  SegmentedControl,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { LayoutTemplate, Plus } from "lucide-react"
import { useState } from "react"
import { TemplatesMessages } from "../shared/messages.ts"
import { STARTERS, type TemplateKind, templateHref } from "../shared/template.ts"
import { client, templatesAtom } from "./client.ts"
import { templateIcon } from "./look.ts"

export const TemplatesPage = () => {
  const t = useT(TemplatesMessages)
  const { state, retry } = useLoadable(templatesAtom)
  const [adding, setAdding] = useState(false)
  const add = (
    <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
      {t("newTemplate")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("templates")}
          documentTitle={t("templates")}
          description={t("templatesHint")}
          actions={add}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("templatesUnreadable")}
        onRetry={retry}
        isEmpty={({ templates, problems }) => templates.length + problems.length === 0}
        empty={
          <EmptyState
            icon={LayoutTemplate}
            title={t("noTemplate")}
            description={t("noTemplateHint")}
            primary={add}
          />
        }
      >
        {({ templates, problems }) => (
          <div className="flex flex-col gap-4">
            <FileProblems problems={problems} />
            <List
              aria-label={t("templates")}
              items={templates}
              getKey={({ id }) => id}
              renderRow={({ id, name, description, icon, kind, fields, file }) => {
                const Icon = templateIcon({ icon, kind })
                return (
                  <Row
                    href={templateHref(id)}
                    leading={<Icon aria-hidden className="size-4 text-tertiary" />}
                    title={name}
                    meta={[
                      t(kind),
                      description || file,
                      t("countFields", { count: fields.length }),
                    ]}
                  />
                )
              }}
            />
          </div>
        )}
      </AsyncContent>
      {adding ? <NewTemplateDialog onClose={() => setAdding(false)} /> : null}
    </Page>
  )
}

const NewTemplateDialog = ({ onClose }: { readonly onClose: () => void }) => {
  const t = useT(TemplatesMessages)
  const [name, setName] = useState("")
  const [kind, setKind] = useState<TemplateKind>("view")
  const { run, pending } = useRun(client.mutation("SaveTemplate"))
  const submit = async () => {
    if (name.trim() === "" || pending) return
    const template = { name: name.trim(), description: "", icon: null, kind, ...STARTERS[kind] }
    const made = await run({ payload: { id: null, was: null, template } })
    if (made !== null) navigate(templateHref(made.value.id))
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t("newTemplate")}
      dirty={name !== ""}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabledReason={name.trim() === "" ? t("needsName") : undefined}
            onClick={() => void submit()}
          >
            {t("create")}
          </Button>
        </>
      }
    >
      <Form onSubmit={submit} aria-label={t("newTemplate")}>
        <Field label={t("name")} required>
          {({ id }) => (
            <Input
              id={id}
              autoFocus
              value={name}
              onChange={({ target }) => setName(target.value)}
            />
          )}
        </Field>
        <Field label={t("kind")} help={t(`${kind}Hint`)}>
          {() => (
            <SegmentedControl<TemplateKind>
              fill
              aria-label={t("kind")}
              value={kind}
              onChange={setKind}
              options={(["view", "text"] as const).map((value) => ({
                value,
                label: t(value),
                icon: templateIcon({ icon: null, kind: value }),
              }))}
            />
          )}
        </Field>
      </Form>
    </Dialog>
  )
}
