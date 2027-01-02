import type { TemplateInfo, TemplateValues } from "@daive/sdk/plugin"
import {
  TemplateBox,
  TemplateForm,
  TemplateSlot,
  templatesAtom,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import { actionIconOf, Button, EmptyState, Loadable, Page, PageHeader } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Check, LayoutDashboard, Pencil, Plus, TextCursorInput } from "lucide-react"
import { type ComponentProps, createContext, type ReactNode, use, useState } from "react"
import type { HomeTemplate } from "../../shared/home.ts"
import { HOME_PAGE, type ListedSpace, type SpacePage } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { ComposedGrid, type GridActions } from "../home/ComposedGrid.tsx"
import { asksContent, PickTemplate } from "../home/TemplateChoice.tsx"
import { client, filledIn, useAnswerInputs } from "./client.ts"
import { SpaceIcon } from "./look.tsx"

/** The space whose page is drawn: what fills its templates. */
const InSpace = createContext<ListedSpace | null>(null)
export const SpaceProvider = InSpace

const useSpace = () => {
  const space = use(InSpace)
  if (space === null) throw new Error("There is no space here")
  return space
}

/** A template filled by its space, which asks once for what it does not say. */
export const Filled = ({
  template,
  name,
  inputs,
  info,
  bare = false,
  actions,
}: {
  readonly template: string
  readonly name?: string | undefined
  readonly inputs: TemplateValues
  readonly info: TemplateInfo | undefined
  readonly bare?: boolean
  readonly actions?: ReactNode
}) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const space = useSpace()
  const { answer, pending } = useAnswerInputs(space.id)
  const [asking, setAsking] = useState(false)
  const filled = info === undefined ? null : filledIn(space, info, inputs)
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
            <Button size="sm" icon={TextCursorInput} onClick={() => setAsking(true)}>
              {t("sayWhich")}
            </Button>
          </div>
        )}
      </TemplateBox>
      <TemplateForm
        template={asking ? asked : null}
        description={t("saidOnce", { space: space.name })}
        submitLabel={t("save")}
        busy={pending}
        onSubmit={async (values) => {
          if (await answer(asked, values)) setAsking(false)
        }}
        onClose={() => setAsking(false)}
      />
    </>
  )
}

const Placed = ({
  one,
  info,
  menu,
}: {
  readonly one: HomeTemplate
  readonly info: TemplateInfo | undefined
  readonly menu: ReactNode
}) => (
  <Filled
    template={one.template}
    name={useText()(one.name)}
    inputs={one.inputs}
    info={info}
    actions={menu}
  />
)
const draw: ComponentProps<typeof ComposedGrid>["draw"] = (one, info, menu) => (
  <Placed one={one} info={info} menu={menu} />
)

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** What I chose for this place alone: what the space says anyway changes with it. */
const chosenIn = (space: ListedSpace, info: TemplateInfo, values: TemplateValues) => {
  const { given } = filledIn(space, info, {})
  return Object.fromEntries(
    Object.entries(values).filter(([name, value]) => !sameValue(value, given[name])),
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
      const inputs = info === undefined ? values : chosenIn(space, info, values)
      return (await change.run({ payload: { ...on, placed, inputs } })) !== null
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
  const { value: all } = useLoadable(templatesAtom)
  const [editing, setEditing] = useState(false)
  const [picking, setPicking] = useState(false)
  const templates = page === null ? space.home : page.templates
  const grid = useGrid(space, page?.id ?? HOME_PAGE, templates)
  const title = page?.name ?? space.name
  const whole = page?.whole ?? null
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
                  <Button
                    icon={editing ? Check : Pencil}
                    variant={editing ? "primary" : "secondary"}
                    onClick={() => setEditing(!editing)}
                  >
                    {t(editing ? "done" : "edit")}
                  </Button>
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
            info={all?.find(({ id }) => id === whole.template)}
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
            valuesOf={({ inputs }, info) => filledIn(space, info, inputs).given}
          />
        )}
      </InSpace>
      <PickTemplate
        title={t("addTemplate")}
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
