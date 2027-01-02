import { FieldChips, FileProblems, navigate, typesOf, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Badge,
  Button,
  Dialog,
  EmptyState,
  Field,
  Form,
  Input,
  KindIcon,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RadioGroup,
  Row,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { LayoutTemplate, Plus } from "lucide-react"
import { useState } from "react"
import { TemplatesMessages } from "../shared/messages.ts"
import { STARTS, type StartId } from "../shared/starters.ts"
import { templateHref } from "../shared/template.ts"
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
              renderRow={({ id, name, description, icon, kind, fields, catalog, file }) => {
                const Icon = templateIcon({ icon, kind })
                return (
                  <Row
                    href={templateHref(id)}
                    leading={<KindIcon icon={Icon} tint="violet" size={28} label={t(kind)} />}
                    title={name}
                    badges={
                      <>
                        <Badge>{t(kind)}</Badge>
                        {catalog === null ? null : <Badge tone="info">{t("inSpaces")}</Badge>}
                      </>
                    }
                    meta={description || file}
                    details={catalog === null ? <FieldChips fields={typesOf(fields)} /> : undefined}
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
  const [start, setStart] = useState<StartId>("milestone")
  const { run, pending } = useRun(client.mutation("SaveTemplate"))
  const submit = async () => {
    if (name.trim() === "" || pending) return
    const template = { name: name.trim(), description: "", ...STARTS[start] }
    const made = await run({ payload: { id: null, was: null, template } })
    if (made !== null) navigate(templateHref(made.value.id))
  }
  return (
    <Dialog
      open
      size="wide"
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
        <Field label={t("startsFrom")} help={t("startsFromHint")}>
          {() => (
            <RadioGroup<StartId>
              variant="cards"
              columns={2}
              aria-label={t("startsFrom")}
              value={start}
              onChange={setStart}
              options={(Object.keys(STARTS) as ReadonlyArray<StartId>).map((value) => ({
                value,
                label: t(`starter_${value}`),
                description: t(`starter_${value}Hint`),
              }))}
            />
          )}
        </Field>
      </Form>
    </Dialog>
  )
}
