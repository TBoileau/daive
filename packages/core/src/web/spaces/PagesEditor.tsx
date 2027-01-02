import { templatesAtom, useLoadable, useRun } from "@daive/sdk/web"
import {
  actionIconOf,
  Button,
  Combobox,
  ConfirmDialog,
  Dialog,
  Field,
  IconButton,
  IconPicker,
  Input,
  List,
  RadioGroup,
  Row,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { type ListedSpace, type SpacePage, spaceHref } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { Answers } from "./Answers.tsx"
import { client } from "./client.ts"
import { forSpace } from "./PageView.tsx"

const PLACED = "placed"
const WHOLE = "whole"

/** The pages of mine in a space. What is on each is changed on it. */
export const PagesEditor = ({
  space,
  isDraft,
}: {
  readonly space: ListedSpace
  /** Something of the space is not saved: a page is in the same file, which cannot change twice. */
  readonly isDraft: boolean
}) => {
  const t = useT(SpacesMessages)
  const disabledReason = isDraft ? t("saveFirst") : undefined
  const text = useText()
  const { value: all = [] } = useLoadable(templatesAtom)
  const remove = useRun(client.mutation("RemovePage"))
  const [edited, setEdited] = useState<SpacePage | "new" | null>(null)
  const [removed, setRemoved] = useState<SpacePage | null>(null)
  return (
    <div className="flex flex-col items-start gap-3">
      {disabledReason === undefined ? null : (
        <p className="text-small text-secondary">{disabledReason}</p>
      )}
      {space.pages.length === 0 ? (
        <p className="text-body text-tertiary">{t("noPage")}</p>
      ) : (
        <List
          aria-label={t("pages")}
          className="w-full"
          items={space.pages}
          getKey={({ id }) => id}
          renderRow={(page) => {
            const Icon = actionIconOf(page.icon)
            const whole = all.find(({ id }) => id === page.whole?.template)
            return (
              <Row
                href={spaceHref(space.id, page.id)}
                leading={<Icon aria-hidden className="size-4 text-tertiary" />}
                title={page.name}
                meta={
                  page.whole === null
                    ? t("countTemplates", { count: page.templates.length })
                    : whole === undefined
                      ? page.whole.template
                      : text(whole.name)
                }
                controls={
                  <>
                    <IconButton
                      icon={Pencil}
                      size="sm"
                      label={t("changePage", { name: page.name })}
                      disabledReason={disabledReason}
                      onClick={() => setEdited(page)}
                    />
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={t("removePage", { name: page.name })}
                      disabledReason={disabledReason}
                      onClick={() => setRemoved(page)}
                    />
                  </>
                }
              />
            )
          }}
        />
      )}
      <Button icon={Plus} disabledReason={disabledReason} onClick={() => setEdited("new")}>
        {t("newPage")}
      </Button>
      <Answers space={space} />
      {edited === null ? null : (
        <PageDialog
          space={space.id}
          page={edited === "new" ? null : edited}
          onClose={() => setEdited(null)}
        />
      )}
      <ConfirmDialog
        open={removed !== null}
        onOpenChange={() => setRemoved(null)}
        tone="danger"
        title={t("removePage", { name: removed?.name ?? "" })}
        body={t("removePageBody")}
        confirmLabel={t("remove")}
        onConfirm={async () => {
          if (removed !== null) await remove.run({ payload: { id: space.id, page: removed.id } })
        }}
      />
    </div>
  )
}

const PageDialog = ({
  space,
  page,
  onClose,
}: {
  readonly space: string
  readonly page: SpacePage | null
  readonly onClose: () => void
}) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const { value: all } = useLoadable(templatesAtom)
  const save = useRun(client.mutation("SavePage"))
  const [name, setName] = useState(page?.name ?? "")
  const [icon, setIcon] = useState(page?.icon ?? "layout-dashboard")
  const [kind, setKind] = useState(page?.whole == null ? PLACED : WHOLE)
  const [template, setTemplate] = useState(page?.whole?.template ?? null)
  const options = useMemo(
    () =>
      forSpace(all ?? []).map((one) => ({
        ...{ value: one.id, label: text(one.name), description: text(one.description) },
        ...{ icon: actionIconOf(one.icon), meta: text(one.from) },
      })),
    [all, text],
  )
  const isWhole = name.trim() !== "" && (kind === PLACED || template !== null)
  const submit = async () => {
    if (!isWhole || save.pending) return
    const inputs = template === page?.whole?.template ? (page?.whole?.inputs ?? {}) : {}
    const whole = kind === WHOLE && template !== null ? { template, inputs } : null
    const payload = { id: space, page: page?.id ?? null, name: name.trim(), icon, whole }
    if ((await save.run({ payload })) !== null) onClose()
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={page === null ? t("newPage") : t("changePage", { name: page.name })}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={save.pending}
            disabled={!isWhole}
            onClick={() => void submit()}
          >
            {t(page === null ? "create" : "save")}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Field label={t("name")} required>
          {({ id }) => (
            <Input
              id={id}
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <Field label={t("icon")}>
          {({ id, labelId }) => (
            <IconPicker
              id={id}
              aria-labelledby={labelId}
              value={icon}
              onChange={(next) => setIcon(next ?? "play")}
            />
          )}
        </Field>
        <RadioGroup
          aria-label={t("pageKind")}
          value={kind}
          onChange={setKind}
          options={[
            { value: PLACED, label: t("pagePlaced"), description: t("pagePlacedHint") },
            { value: WHOLE, label: t("pageWhole"), description: t("pageWholeHint") },
          ]}
        />
        {kind === WHOLE ? (
          <Field label={t("template")} required>
            {({ id }) => (
              <Combobox
                id={id}
                placeholder={t("pickTemplate")}
                value={template}
                options={options}
                onChange={setTemplate}
              />
            )}
          </Field>
        ) : null}
      </form>
    </Dialog>
  )
}
