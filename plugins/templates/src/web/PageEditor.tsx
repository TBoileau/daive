import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  Found,
  GuidedForm,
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
  IconPicker,
  Input,
  KindIcon,
  Page,
  PageHeader,
  PreviewCard,
  RadioGroup,
  Select,
  Step,
  Steps,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { LayoutTemplate, Play, Rocket, Tag } from "lucide-react"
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
  const { template, runnable, isRead, problems } = usePageParts(value)
  const shows = template?.name ?? value.template
  const runs = runnable?.name ?? value.script.id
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
          leading={
            <KindIcon
              icon={actionIconOf(value.icon ?? PAGE_ICON)}
              tint="violet"
              size={36}
              label={t("page")}
            />
          }
          title={value.name || t("newPage")}
          documentTitle={saved?.name ?? t("newPage")}
          description={value.description || t("pagesHint")}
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
      <GuidedForm
        isNew={saved === null}
        createLabel={t("create")}
        closeHref={saved === null ? PAGES : pageHref(saved.id)}
        dirty={draft.dirty}
        pending={save.pending}
        disabledReason={disabledReason}
        onSave={() => void onSave()}
        onDiscard={draft.discard}
        aside={
          <PreviewCard title={t("whatHappens")} icon={Rocket}>
            <Steps>
              <Step number={1} title={t("inMenu")} muted={value.name.trim() === ""}>
                {value.name || t("needsName")}
              </Step>
              <Step number={2} title={t("whatFillsIt")} muted={value.script.id === ""}>
                {runs || t("needsScript")}
              </Step>
              <Step number={3} title={t("whatItShows")} muted={value.template === ""}>
                {shows || t("needsTemplate")}
              </Step>
            </Steps>
          </PreviewCard>
        }
        steps={[
          {
            id: "identity",
            title: t("stepIdentity"),
            summary: [value.name, value.description].filter(Boolean).join(" · "),
            sections: [
              {
                id: "about",
                icon: Tag,
                title: t("whatItIs"),
                description: t("whatItIsHint"),
                status: value.name.trim() === "" ? "pending" : "done",
                children: (
                  <>
                    <Field label={t("name")} required>
                      {({ id }) => (
                        <Input
                          id={id}
                          autoFocus={saved === null}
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
                  </>
                ),
              },
            ],
          },
          {
            id: "content",
            title: t("stepContent"),
            description: t("stepContentHint"),
            summary: [shows, runs].filter(Boolean).join(" · "),
            sections: [
              {
                id: "template",
                icon: LayoutTemplate,
                title: t("whatItShows"),
                description: t("templatesHint"),
                status: value.template === "" ? "pending" : "done",
                children: <TemplateField value={value} change={change} />,
              },
              {
                id: "script",
                icon: Play,
                title: t("whatFillsIt"),
                description: t("whatFillsItHint"),
                status:
                  value.script.id === ""
                    ? "pending"
                    : isPicked && isRead && problems.length > 0
                      ? { issues: problems.length }
                      : "done",
                children: (
                  <>
                    <ScriptField value={value} change={change} />
                    {!isPicked || !isRead ? null : problems.length > 0 ? (
                      <Misfits problems={problems} />
                    ) : (
                      <Banner tone="success">{t("fits")}</Banner>
                    )}
                    {template?.kind === "view" ? (
                      <Field label={t("form")}>
                        {() => (
                          <RadioGroup<PageFile["form"]>
                            variant="cards"
                            columns={2}
                            aria-label={t("form")}
                            value={value.form}
                            onChange={(form) => change({ form })}
                            options={[
                              {
                                value: "page",
                                label: t("formPage"),
                                description: t("formPageHint"),
                              },
                              {
                                value: "view",
                                label: t("formView"),
                                description: t("formViewHint"),
                              },
                            ]}
                          />
                        )}
                      </Field>
                    ) : null}
                  </>
                ),
              },
            ],
          },
          { id: "review", title: t("stepReview"), description: t("stepReviewHint") },
        ]}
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
  // The others are filled by what Daive holds.
  const templates = (read?.templates ?? []).filter(({ catalog }) => catalog === null)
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
