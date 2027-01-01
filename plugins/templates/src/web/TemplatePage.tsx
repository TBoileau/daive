import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  descriptorsOf,
  FieldsEditor,
  Found,
  filledIn,
  navigate,
  RemoveButton,
  schemasAtom,
  useDraft,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import {
  Card,
  DataList,
  Field,
  FormActionBar,
  GroupLabel,
  IconPicker,
  Input,
  KindIcon,
  Page,
  PageHeader,
  PageNotFound,
  SchemaFields,
  Switch,
  schemaIsWhole,
  TabPanel,
  Tabs,
  toast,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useEffect, useMemo, useState } from "react"
import { TemplatesMessages } from "../shared/messages.ts"
import { pageHref } from "../shared/page.ts"
import { KIND_ICONS, type ListedTemplate, type Template } from "../shared/template.ts"
import { client, pagesAtom, templatesAtom } from "./client.ts"
import { templateIcon } from "./look.ts"
import { SourceEditor } from "./SourceEditor.tsx"
import { TemplateView } from "./TemplateView.tsx"

export const TemplatePage = ({ params }: PageProps) => {
  const t = useT(TemplatesMessages)
  return (
    <Found
      from={useLoadable(templatesAtom)}
      errorTitle={t("templatesUnreadable")}
      find={({ templates }) => templates.find(({ id }) => id === params.id)}
      missing={
        <PageNotFound
          title={t("unknownTemplate")}
          description={t("templatesHint")}
          back={{ label: t("templates"), href: "/templates" }}
        />
      }
    >
      {(saved) => <TemplateEditor key={saved.id} saved={saved} />}
    </Found>
  )
}

/** `value` once it has stopped changing: a preview is not made at each key. */
const useSettled = <A,>(value: A, delay = 400) => {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}

const templateOf = ({ id, file, version, ...template }: ListedTemplate): Template => template

const TABS = ["code", "data", "example", "about"] as const

const TemplateEditor = ({ saved }: { readonly saved: ListedTemplate }) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const draft = useDraft<Template, string>(templateOf(saved), saved.version)
  const save = useRun(client.mutation("SaveTemplate"))
  const remove = useRun(client.mutation("RemoveTemplate"))
  const [tab, setTab] = useState<string>("code")
  const [unread, setUnread] = useState(false)
  const { value } = draft
  const change = (next: Partial<Template>) => draft.change({ ...value, ...next })

  const disabledReason =
    value.name.trim() === ""
      ? t("needsName")
      : unread || !schemaIsWhole(value.fields)
        ? t("needsFields")
        : undefined
  const onSave = async () => {
    if (disabledReason !== undefined || save.pending || !draft.dirty) return
    // A field that is gone leaves nothing in the example.
    const example = filledIn(value.fields, value.example, []) as Template["example"]
    const template = { ...value, example }
    const done = await save.run({ payload: { id: saved.id, was: draft.on, template } })
    if (done === null) return
    draft.settle(value)
    const { problem } = done.value
    if (problem !== null) {
      toast({ tone: "warning", title: t("savedBroken", { reason: text(problem) }) })
    }
  }
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("templates"), href: "/templates" }]}
          leading={
            <KindIcon icon={templateIcon(value)} tint="violet" size={36} label={t(value.kind)} />
          }
          title={value.name || saved.name}
          documentTitle={saved.name}
          description={value.description || t(value.kind)}
          actions={
            <RemoveButton
              label={t("removeTemplate")}
              title={t("removeTemplateTitle", { name: saved.name })}
              body={t("removeBody")}
              confirmLabel={t("remove")}
              onRemove={async () => {
                if ((await remove.run({ payload: { id: saved.id } })) !== null) {
                  navigate("/templates")
                }
              }}
            />
          }
        />
      }
    >
      <div className="@container">
        <div className="grid items-start gap-6 @[900px]:grid-cols-2">
          <Tabs
            aria-label={t("template")}
            value={tab}
            onChange={setTab}
            items={TABS.map((one) => ({
              value: one,
              label: t(one),
              ...(one === "data" ? { count: value.fields.length } : {}),
            }))}
          >
            <TabPanel value="code">
              <SourceEditor
                template={{ ...saved, ...value }}
                onChange={(source) => change({ source })}
                onSave={() => void onSave()}
              />
            </TabPanel>
            <TabPanel value="data" className="flex flex-col gap-3">
              <p className="text-body text-secondary">{t("dataHint")}</p>
              <FieldsEditor
                aria-label={t("data")}
                empty={t("noField")}
                fields={value.fields}
                onChange={(fields) => change({ fields })}
                onUnread={setUnread}
              />
            </TabPanel>
            <TabPanel value="example" className="flex flex-col gap-4">
              <p className="text-body text-secondary">{t("exampleHint")}</p>
              <ExampleFields value={value} onChange={(example) => change({ example })} />
            </TabPanel>
            <TabPanel value="about" className="flex flex-col gap-5">
              <About value={value} saved={saved} change={change} />
            </TabPanel>
          </Tabs>
          <Preview value={value} />
        </div>
      </div>
      <FormActionBar
        width="full"
        dirty={draft.dirty || unread}
        pending={save.pending}
        disabledReason={disabledReason}
        onSave={() => void onSave()}
        onDiscard={draft.discard}
      />
    </Page>
  )
}

const ExampleFields = ({
  value: { fields, example },
  onChange,
}: {
  readonly value: Template
  readonly onChange: (example: Template["example"]) => void
}) => {
  const t = useT(TemplatesMessages)
  const { value: named } = useLoadable(schemasAtom)
  const drawn = useMemo(() => descriptorsOf(fields, named), [fields, named])
  return fields.length === 0 ? (
    <p className="text-body text-tertiary">{t("noField")}</p>
  ) : (
    <SchemaFields
      fields={drawn}
      values={example}
      onChange={(name, next) => onChange({ ...example, [name]: next } as Template["example"])}
    />
  )
}

/** What it looks like now, before it is saved. */
const Preview = ({ value }: { readonly value: Template }) => {
  const t = useT(TemplatesMessages)
  const [isEmpty, setEmpty] = useState(false)
  const { value: named } = useLoadable(schemasAtom)
  const settled = useSettled(value)
  const data = useMemo(
    () =>
      isEmpty
        ? null
        : filledIn(settled.fields, settled.example, descriptorsOf(settled.fields, named)),
    [isEmpty, settled.fields, settled.example, named],
  )
  return (
    <section
      aria-label={t("preview")}
      className="flex min-w-0 flex-col gap-4 pt-1 @[900px]:sticky @[900px]:top-24"
    >
      <div className="flex h-9 items-center justify-between gap-3">
        <GroupLabel>{t("preview")}</GroupLabel>
        {value.kind === "view" ? (
          <Switch checked={isEmpty} label={t("previewWithout")} onChange={setEmpty} />
        ) : null}
      </div>
      <Card>
        <TemplateView template={settled} data={data} />
      </Card>
    </section>
  )
}

const About = ({
  value,
  saved,
  change,
}: {
  readonly value: Template
  readonly saved: ListedTemplate
  readonly change: (next: Partial<Template>) => void
}) => {
  const t = useT(TemplatesMessages)
  const { value: known } = useLoadable(pagesAtom)
  const users = (known?.pages ?? []).filter(({ template }) => template === saved.id)
  return (
    <>
      <Field label={t("name")} required>
        {({ id }) => (
          <Input
            id={id}
            value={value.name}
            onChange={({ target }) => change({ name: target.value })}
          />
        )}
      </Field>
      <Field label={t("descriptionField")}>
        {({ id }) => (
          <Input
            id={id}
            value={value.description}
            onChange={({ target }) => change({ description: target.value })}
          />
        )}
      </Field>
      <Field label={t("icon")}>
        {({ id, labelId }) => (
          <div>
            <IconPicker
              id={id}
              aria-labelledby={labelId}
              value={value.icon ?? KIND_ICONS[value.kind]}
              onChange={(icon) => change({ icon })}
            />
          </div>
        )}
      </Field>
      <DataList
        layout="stacked"
        items={[
          { key: t("file"), value: saved.file, mono: true },
          ...(users.length === 0
            ? []
            : [
                {
                  key: t("usedBy"),
                  value: (
                    <span className="flex flex-wrap gap-x-3">
                      {users.map(({ id, name }) => (
                        <a key={id} className="text-link hover:underline" href={pageHref(id)}>
                          {name}
                        </a>
                      ))}
                    </span>
                  ),
                },
              ]),
        ]}
      />
    </>
  )
}
