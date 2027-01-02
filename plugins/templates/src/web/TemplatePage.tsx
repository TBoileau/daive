import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  descriptorsOf,
  FieldsEditor,
  Found,
  filledIn,
  hasRoomBeside,
  navigate,
  RemoveButton,
  schemasAtom,
  useDraft,
  useLoadable,
  useRun,
  Workbench,
  WorkbenchForm,
} from "@daive/sdk/web"
import {
  Badge,
  Button,
  DataList,
  Field,
  FormSection,
  IconPicker,
  Input,
  KindIcon,
  PageNotFound,
  RadioGroup,
  SchemaFields,
  SplitPane,
  Switch,
  schemaIsWhole,
  toast,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Schema } from "effect"
import { Braces, Code, Eye, EyeOff, LayoutDashboard, Settings2 } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { Catalog, EMPTY_CATALOG } from "../shared/catalog.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import { pageHref } from "../shared/page.ts"
import { KIND_ICONS, type ListedTemplate, type Template } from "../shared/template.ts"
import { CatalogEditor } from "./CatalogEditor.tsx"
import { CatalogSettings } from "./CatalogSettings.tsx"
import { client, pagesAtom, templatesAtom } from "./client.ts"
import { templateIcon } from "./look.ts"
import { PreviewFrame } from "./PreviewFrame.tsx"
import { SourceEditor } from "./SourceEditor.tsx"
import { StorePreview } from "./StorePreview.tsx"
import { TemplateView } from "./TemplateView.tsx"

export const TemplatePage = ({ params }: PageProps) => {
  const t = useT(TemplatesMessages)
  return (
    <Found
      fill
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

const isCatalog = Schema.is(Catalog)

const TemplateEditor = ({ saved }: { readonly saved: ListedTemplate }) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const draft = useDraft<Template, string>(templateOf(saved), saved.version)
  const save = useRun(client.mutation("SaveTemplate"))
  const remove = useRun(client.mutation("RemoveTemplate"))
  const [tab, setTab] = useState<string>("code")
  const [unread, setUnread] = useState(false)
  const [isPreviewed, setPreviewed] = useState(hasRoomBeside)
  const { value } = draft
  const change = (next: Partial<Template>) => draft.change({ ...value, ...next })
  // What was said of the stores is still there when I come back to them.
  const left = useRef(value.catalog)
  if (value.catalog !== null) left.current = value.catalog

  const disabledReason =
    value.name.trim() === ""
      ? t("needsName")
      : value.catalog !== null
        ? isCatalog(value.catalog)
          ? undefined
          : t("needsInputs")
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
  const { catalog } = value
  const count = catalog === null ? value.fields.length : catalog.reads.length
  return (
    <Workbench
      breadcrumb={[{ label: t("templates"), href: "/templates" }]}
      leading={
        <KindIcon icon={templateIcon(value)} tint="violet" size={28} label={t(value.kind)} />
      }
      title={value.name || saved.name}
      documentTitle={saved.name}
      status={<Badge>{t(value.kind)}</Badge>}
      tab={tab}
      onTab={(next) => {
        setTab(next)
        // It covers what is chosen.
        if (!hasRoomBeside()) setPreviewed(false)
      }}
      tabs={[
        { value: "code", label: t("code"), icon: Code },
        {
          ...{ value: "data", label: t("data"), icon: Braces },
          ...(count > 0 ? { count } : {}),
        },
        { value: "about", label: t("settings"), icon: Settings2 },
      ]}
      dirty={draft.dirty || unread}
      pending={save.pending}
      disabledReason={disabledReason}
      onSave={() => void onSave()}
      onDiscard={draft.discard}
      actions={
        <>
          <Button
            variant="ghost"
            icon={isPreviewed ? EyeOff : Eye}
            onClick={() => setPreviewed(!isPreviewed)}
          >
            {t(isPreviewed ? "hidePreview" : "showPreview")}
          </Button>
          <RemoveButton
            label={t("removeTemplate")}
            title={t("removeTemplateTitle", { name: saved.name })}
            body={t("removeBody")}
            confirmLabel={t("remove")}
            onRemove={async () => {
              if ((await remove.run({ payload: { id: saved.id } })) !== null) navigate("/templates")
            }}
          />
        </>
      }
    >
      <SplitPane
        id="templates.editor"
        className="min-h-0 flex-1 border-t border-subtle"
        cover={720}
        panes={[
          {
            ...{ id: "code", default: "fill" as const, min: 340 },
            children: (
              <div className="flex h-full min-h-0 min-w-0 flex-col">
                {/* Hidden rather than gone: what was typed can still be undone. */}
                <div
                  role="tabpanel"
                  aria-label={t("code")}
                  className={tab === "code" ? "flex min-h-0 flex-1 flex-col" : "hidden"}
                >
                  <SourceEditor
                    template={{ ...saved, ...value }}
                    onChange={(source) => change({ source })}
                    onSave={() => void onSave()}
                  />
                </div>
                <WorkbenchForm label={t("data")} shown={tab === "data"}>
                  <FilledBy
                    byStores={catalog !== null}
                    onChange={(byStores) =>
                      change({ catalog: byStores ? (left.current ?? EMPTY_CATALOG) : null })
                    }
                  />
                  {catalog !== null ? (
                    <CatalogEditor
                      catalog={catalog}
                      change={(next) => change({ catalog: { ...catalog, ...next } })}
                    />
                  ) : (
                    <>
                      <FormSection
                        id="data"
                        variant="step"
                        icon={Braces}
                        title={t("dataTitle")}
                        description={t("dataHint")}
                      >
                        <FieldsEditor
                          key={draft.discards}
                          aria-label={t("data")}
                          empty={t("noField")}
                          fields={value.fields}
                          onChange={(fields) => change({ fields })}
                          onUnread={setUnread}
                        />
                      </FormSection>
                      <FormSection
                        id="example"
                        variant="step"
                        icon={Eye}
                        title={t("exampleTitle")}
                        description={t("exampleHint")}
                      >
                        <ExampleFields value={value} onChange={(example) => change({ example })} />
                      </FormSection>
                    </>
                  )}
                </WorkbenchForm>
                <WorkbenchForm label={t("settings")} shown={tab === "about"}>
                  <FormSection
                    id="about"
                    variant="step"
                    icon={Settings2}
                    title={t("about")}
                    description={t("settingsHint")}
                  >
                    <About value={value} saved={saved} change={change} />
                  </FormSection>
                  {catalog === null ? null : (
                    <FormSection
                      id="catalog"
                      variant="step"
                      icon={LayoutDashboard}
                      title={t("whereShown")}
                      description={t("whereShownHint")}
                    >
                      <CatalogSettings
                        id={saved.id}
                        catalog={catalog}
                        onChange={(next) => change({ catalog: next })}
                      />
                    </FormSection>
                  )}
                </WorkbenchForm>
              </div>
            ),
          },
          {
            ...{ id: "preview", label: t("preview"), default: 520, min: 300, max: 1100 },
            ...(isPreviewed ? {} : { collapsed: 0 }),
            children: isPreviewed ? <Preview value={value} /> : null,
          },
        ]}
      />
    </Workbench>
  )
}

/** Who gives it its data. */
const FilledBy = ({
  byStores,
  onChange,
}: {
  readonly byStores: boolean
  readonly onChange: (byStores: boolean) => void
}) => {
  const t = useT(TemplatesMessages)
  return (
    <RadioGroup
      variant="cards"
      columns={2}
      aria-label={t("filledBy")}
      value={byStores ? "stores" : "script"}
      onChange={(next) => onChange(next === "stores")}
      options={[
        { value: "stores", label: t("byStores"), description: t("byStoresHint") },
        { value: "script", label: t("byScript"), description: t("byScriptHint") },
      ]}
    />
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
  const settled = useSettled(value)
  return settled.catalog === null ? (
    <ExamplePreview settled={settled} />
  ) : (
    <StorePreview value={settled} catalog={settled.catalog} />
  )
}

const ExamplePreview = ({ settled }: { readonly settled: Template }) => {
  const t = useT(TemplatesMessages)
  const [isEmpty, setEmpty] = useState(false)
  const { value: named } = useLoadable(schemasAtom)
  const data = useMemo(
    () =>
      isEmpty
        ? null
        : filledIn(settled.fields, settled.example, descriptorsOf(settled.fields, named)),
    [isEmpty, settled.fields, settled.example, named],
  )
  return (
    <PreviewFrame
      actions={
        settled.kind === "view" ? (
          <Switch checked={isEmpty} label={t("previewWithout")} onChange={setEmpty} />
        ) : null
      }
    >
      <TemplateView template={settled} data={data} />
    </PreviewFrame>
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
