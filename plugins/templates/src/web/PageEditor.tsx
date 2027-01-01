import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  Found,
  navigate,
  RemoveButton,
  runnablesAtom,
  useDraft,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import {
  actionIconOf,
  Banner,
  Combobox,
  Field,
  FormActionBar,
  FormSection,
  IconPicker,
  Input,
  Page,
  PageHeader,
  SegmentedControl,
  Select,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { LayoutTemplate, PanelsTopLeft, Play, Tag } from "lucide-react"
import { TemplatesMessages } from "../shared/messages.ts"
import {
  type ListedPage,
  PAGE_ICON,
  PAGES,
  type Page as PageFile,
  pageHref,
} from "../shared/page.ts"
import { client, pagesAtom, templatesAtom } from "./client.ts"
import { templateIcon } from "./look.ts"
import { Misfits, NoPage } from "./PagePage.tsx"
import { usePageParts } from "./usePageParts.ts"

const EMPTY: PageFile = {
  ...{ name: "", description: "", icon: null, template: "", form: "page" },
  script: { kind: "", id: "" },
}
const pageOf = ({ id, file, version, ...page }: ListedPage): PageFile => page

export const NewPage = () => <PageEditor saved={null} />

export const EditPage = ({ params }: PageProps) => {
  const t = useT(TemplatesMessages)
  return (
    <Found
      from={useLoadable(pagesAtom)}
      errorTitle={t("pagesUnreadable")}
      find={({ pages }) => pages.find(({ id }) => id === params.id)}
      missing={<NoPage />}
    >
      {(saved) => <PageEditor key={saved.id} saved={saved} />}
    </Found>
  )
}

const PageEditor = ({ saved }: { readonly saved: ListedPage | null }) => {
  const t = useT(TemplatesMessages)
  const draft = useDraft<PageFile, string | null>(
    saved === null ? EMPTY : pageOf(saved),
    saved?.version ?? null,
  )
  const save = useRun(client.mutation("SavePage"))
  const remove = useRun(client.mutation("RemovePage"))
  const { value } = draft
  const { template, isRead, problems } = usePageParts(value)
  const change = (next: Partial<PageFile>) => draft.change({ ...value, ...next })
  const isPicked = value.template !== "" && value.script.id !== ""

  const disabledReason =
    value.name.trim() === ""
      ? t("needsName")
      : value.template === ""
        ? t("needsTemplate")
        : value.script.id === ""
          ? t("needsScript")
          : undefined
  const onSave = async () => {
    if (disabledReason !== undefined || save.pending) return
    const payload = { id: saved?.id ?? null, was: draft.on, page: value }
    const done = await save.run({ payload })
    if (done === null) return
    draft.settle(value)
    navigate(pageHref(done.value.id))
  }
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[
            { label: t("pages"), href: PAGES },
            ...(saved === null ? [] : [{ label: saved.name, href: pageHref(saved.id) }]),
          ]}
          title={saved === null ? t("newPage") : t("edit")}
          documentTitle={saved?.name ?? t("newPage")}
          actions={
            saved === null ? undefined : (
              <RemoveButton
                label={t("removePage")}
                title={t("removeTemplateTitle", { name: saved.name })}
                body={t("removeBody")}
                confirmLabel={t("remove")}
                onRemove={async () => {
                  if ((await remove.run({ payload: { id: saved.id } })) !== null) navigate(PAGES)
                }}
              />
            )
          }
        />
      }
    >
      <div className="flex min-w-0 flex-col gap-5">
        <FormSection id="about" variant="step" icon={Tag} title={t("about")}>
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
                  value={value.icon ?? PAGE_ICON}
                  onChange={(icon) => change({ icon })}
                />
              </div>
            )}
          </Field>
        </FormSection>
        <FormSection id="template" variant="step" icon={LayoutTemplate} title={t("whatItShows")}>
          <TemplateField value={value} change={change} />
        </FormSection>
        <FormSection id="script" variant="step" icon={Play} title={t("whatFillsIt")}>
          <ScriptField value={value} change={change} />
          {!isPicked || !isRead ? null : problems.length > 0 ? (
            <Misfits problems={problems} />
          ) : (
            <Banner tone="success">{t("fits")}</Banner>
          )}
          {template?.kind === "view" ? (
            <Field
              label={t("form")}
              help={value.form === "view" ? t("formViewHint") : t("formPageHint")}
            >
              {() => (
                <SegmentedControl<PageFile["form"]>
                  aria-label={t("form")}
                  value={value.form}
                  onChange={(form) => change({ form })}
                  options={[
                    { value: "page", label: t("formPage"), icon: PanelsTopLeft },
                    { value: "view", label: t("formView"), icon: LayoutTemplate },
                  ]}
                />
              )}
            </Field>
          ) : null}
        </FormSection>
      </div>
      <FormActionBar
        width="full"
        dirty={draft.dirty}
        saveLabel={saved === null ? t("create") : undefined}
        pending={save.pending}
        disabledReason={disabledReason}
        onSave={() => void onSave()}
        onDiscard={draft.discard}
      />
    </Page>
  )
}

interface PartProps {
  readonly value: PageFile
  readonly change: (next: Partial<PageFile>) => void
}

const TemplateField = ({ value, change }: PartProps) => {
  const t = useT(TemplatesMessages)
  const { value: read } = useLoadable(templatesAtom)
  const templates = read?.templates ?? []
  return (
    <Field label={t("template")} required>
      {({ id }) => (
        <Select
          id={id}
          className="w-full"
          placeholder={t("pickTemplate")}
          value={value.template || null}
          options={templates.map((one) => ({
            value: one.id,
            label: one.name,
            icon: templateIcon(one),
          }))}
          onChange={(template) => {
            const isText = templates.find((one) => one.id === template)?.kind === "text"
            // A text has no form.
            change({ template, ...(isText ? { form: "page" as const } : {}) })
          }}
        />
      )}
    </Field>
  )
}

const ScriptField = ({ value: { script }, change }: PartProps) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { value: work } = useLoadable(runnablesAtom)
  const runnables = work?.runnables ?? []
  return (
    <Field label={t("script")} required>
      {({ id }) => (
        <Combobox
          id={id}
          placeholder={t("pickScript")}
          value={script.id === "" ? null : `${script.kind}:${script.id}`}
          // What works on an item has none here.
          options={runnables
            .filter(({ on }) => on.length === 0)
            .map((one) => {
              const kind = work?.kinds.find(({ id }) => id === one.kind)
              return {
                value: `${one.kind}:${one.id}`,
                label: one.name,
                icon: actionIconOf(one.icon ?? kind?.icon ?? null),
                meta: kind === undefined ? one.kind : text(kind.name),
              }
            })}
          onChange={(picked) => {
            const one = runnables.find(({ kind, id }) => `${kind}:${id}` === picked)
            if (one !== undefined) change({ script: { kind: one.kind, id: one.id } })
          }}
        />
      )}
    </Field>
  )
}
