import { onceKey, shownAs, type TemplateInfo, type TemplateValues } from "@daive/sdk/plugin"
import {
  TemplateBox,
  TemplateForm,
  TemplateSlot,
  templatesAtom,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import { filledBy } from "@daive/sdk/work"
import { actionIconOf, Button, EmptyState, Loadable, Page, PageHeader } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { LayoutDashboard, Plus, TextCursorInput } from "lucide-react"
import { type ComponentProps, createContext, type ReactNode, use, useState } from "react"
import type { HomeTemplate } from "../../shared/home.ts"
import { HOME_PAGE, type ListedSpace, type SpacePage } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { ArrangeButton, ComposedGrid, type GridActions } from "../home/ComposedGrid.tsx"
import { asksContent, PickTemplate } from "../home/TemplateChoice.tsx"
import { client, useKeepInputs } from "./client.ts"
import { SpaceIcon } from "./look.tsx"

/** The space whose page is drawn: what fills its templates. */
const InSpace = createContext<ListedSpace | null>(null)
export const SpaceProvider = InSpace

const useSpace = () => {
  const space = use(InSpace)
  if (space === null) throw new Error("There is no space here")
  return space
}

/** A template filled by its space, which asks for what it does not say. */
export const Filled = ({
  template,
  name,
  inputs,
  info,
  bare = false,
  actions,
  onAnswer,
}: {
  readonly template: string
  readonly name?: string | undefined
  readonly inputs: TemplateValues
  readonly info: TemplateInfo | undefined
  readonly bare?: boolean
  readonly actions?: ReactNode
  /** Keeps all it is given. Nothing is asked without it. */
  readonly onAnswer?: ((values: TemplateValues) => Promise<boolean>) | undefined
}) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const space = useSpace()
  const { value: all = [] } = useLoadable(templatesAtom)
  const [asking, setAsking] = useState(false)
  const [keeping, setKeeping] = useState(false)
  // The one in its place may take more of what the space says.
  const filled = info === undefined ? null : filledBy(space, shownAs(all, info), inputs)
  if (info === undefined || filled === null || filled.missing.length === 0) {
    return (
      <TemplateSlot
        template={template}
        inputs={filled?.given ?? inputs}
        name={name}
        place="space"
        bare={bare}
        actions={actions}
      />
    )
  }
  const asked = {
    ...info,
    inputs: Object.fromEntries(
      Object.entries(info.inputs).filter(([name]) => filled.missing.includes(name)),
    ),
  }
  const labels = Object.values(asked.inputs).map(({ label }) => text(label))
  const save = async (values: TemplateValues) => {
    setKeeping(true)
    const kept = await onAnswer?.({ ...inputs, ...values })
    setKeeping(false)
    if (kept === true) setAsking(false)
  }
  return (
    <>
      <TemplateBox
        title={text(info.name)}
        icon={actionIconOf(info.icon)}
        state={Loadable.ready(labels)}
        errorTitle=""
        actions={actions}
      >
        {(labels) => (
          <div className="flex flex-col items-start gap-3">
            <p className="text-body text-secondary">{t("misses", { what: labels.join(", ") })}</p>
            {onAnswer === undefined ? null : (
              <Button size="sm" icon={TextCursorInput} onClick={() => setAsking(true)}>
                {t("sayWhich")}
              </Button>
            )}
          </div>
        )}
      </TemplateBox>
      <TemplateForm
        template={asking ? asked : null}
        description={
          Object.values(asked.inputs).every((input) => onceKey(input) !== null)
            ? t("saidOnce", { space: space.name })
            : undefined
        }
        submitLabel={t("save")}
        busy={keeping}
        onSubmit={save}
        onClose={() => setAsking(false)}
      />
    </>
  )
}

const useGrid = (
  space: ListedSpace,
  page: string,
  templates: ReadonlyArray<HomeTemplate>,
): GridActions & { readonly place: (template: string) => Promise<boolean> } => {
  const { value: all } = useLoadable(templatesAtom)
  const arrange = useRun(client.mutation("ArrangePage"))
  const takeOff = useRun(client.mutation("TakeOffPage"))
  const putBack = useRun(client.mutation("PutBackOnPage"))
  const change = useRun(client.mutation("ChangeOnPage"))
  const place = useRun(client.mutation("PlaceOnPage"))
  const keep = useKeepInputs(space)
  const on = { id: space.id, page }
  return {
    saving: change.pending,
    arrange: async (places) => (await arrange.run({ payload: { ...on, places } })) !== null,
    takeOff: async (placed) => (await takeOff.run({ payload: { ...on, placed } })) !== null,
    putBack: async (placed) => (await putBack.run({ payload: { ...on, placed } })) !== null,
    setInputs: async (placed, values) => {
      const info = all?.find(
        ({ id }) => id === templates.find((one) => one.id === placed)?.template,
      )
      const save = async (inputs: TemplateValues) =>
        (await change.run({ payload: { ...on, placed, inputs } })) !== null
      return info === undefined ? save(values) : keep(info, values, save)
    },
    place: async (template) =>
      (await place.run({ payload: { ...on, template, inputs: {} } })) !== null,
  }
}

/** A page of a space: the templates I place on it, or the one that is all of it. */
export const PageView = ({
  space,
  page,
  banner,
}: {
  readonly space: ListedSpace
  /** `null` for its first page. */
  readonly page: SpacePage | null
  readonly banner: ReactNode
}) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const { value: all } = useLoadable(templatesAtom)
  const [editing, setEditing] = useState(false)
  const [picking, setPicking] = useState(false)
  const templates = page === null ? space.home : page.templates
  const grid = useGrid(space, page?.id ?? HOME_PAGE, templates)
  const title = page?.name ?? space.name
  const whole = page?.whole ?? null
  const wholeInfo = all?.find(({ id }) => id === whole?.template)
  const keep = useKeepInputs(space)
  const savePage = useRun(client.mutation("SavePage"))
  const draw: ComponentProps<typeof ComposedGrid>["draw"] = (one, info, menu) => (
    <Filled
      template={one.template}
      name={text(one.name)}
      inputs={one.inputs}
      info={info}
      actions={menu}
      onAnswer={(values) => grid.setInputs(one.id, values)}
    />
  )
  const add = () => setPicking(true)
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          title={title}
          documentTitle={page === null ? title : `${title} · ${space.name}`}
          leading={<SpaceIcon space={page === null ? space : { ...space, icon: page.icon }} />}
          actions={
            whole !== null ? undefined : (
              <>
                <Button icon={Plus} onClick={add}>
                  {t("addTemplate")}
                </Button>
                {templates.length === 0 && !editing ? null : (
                  <ArrangeButton editing={editing} onChange={setEditing} />
                )}
              </>
            )
          }
        />
      }
    >
      {banner}
      <InSpace value={space}>
        {whole !== null ? (
          <Filled
            bare
            template={whole.template}
            inputs={whole.inputs}
            info={wholeInfo}
            onAnswer={async (values) => {
              if (page === null || wholeInfo === undefined) return false
              const { id, name, icon } = page
              return keep(wholeInfo, values, async (inputs) => {
                const next = { id: space.id, page: id, name, icon, whole: { ...whole, inputs } }
                return (await savePage.run({ payload: next })) !== null
              })
            }}
          />
        ) : templates.length === 0 ? (
          <EmptyState
            icon={LayoutDashboard}
            title={t("pageEmpty")}
            description={t("pageEmptyHint")}
            primary={
              <Button variant="primary" icon={Plus} onClick={add}>
                {t("addTemplate")}
              </Button>
            }
          />
        ) : (
          <ComposedGrid
            aria-label={title}
            templates={templates}
            actions={grid}
            editing={editing}
            draw={draw}
            valuesOf={({ inputs }, info) => filledBy(space, info, inputs).given}
          />
        )}
      </InSpace>
      <PickTemplate
        title={t("addTemplate")}
        place="space"
        valuesOf={(info) => filledBy(space, info, {}).given}
        templates={picking ? forSpace(all ?? []) : null}
        onPick={(template) => {
          setPicking(false)
          void grid.place(template.id)
        }}
        onClose={() => setPicking(false)}
      />
    </Page>
  )
}

/** Those I may place in a space. One whose place is taken is not offered: the other is. */
export const forSpace = (all: ReadonlyArray<TemplateInfo>) =>
  all.filter((one) => one.places.includes("space") && !asksContent(one) && one.replacedBy === null)
