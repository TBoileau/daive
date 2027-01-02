import type { useDraft } from "@daive/sdk/web"
import { GuidedForm, storesAtom, useLoadable, viewsAtom } from "@daive/sdk/web"
import { readSpaceView } from "@daive/sdk/work"
import {
  actionIconOf,
  ButtonColorPicker,
  Combobox,
  Field,
  IconPicker,
  Input,
  MenuEditor,
  PreviewCard,
  Select,
  SpaceButton,
  Step,
  Steps,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Hash, ListFilter, Menu, Orbit, Palette, Settings, Tag } from "lucide-react"
import { useMemo } from "react"
import {
  type ComposedSpace,
  SETTINGS_PAGE,
  type Space,
  type SpaceCount,
  spaceHref,
} from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { useEntriesOfDaive } from "../shell/useEntries.ts"
import { subjectsAtom } from "./client.ts"
import { pagesOf } from "./menu.ts"

const COUNTS = ["progress", "waiting", "view", "none"] as const
const NO_PAGE: Space["pages"] = []

/** A pair as one value of a list, and back. */
const joined = (...parts: readonly [string, string]) => JSON.stringify(parts)
const split = (value: string) => JSON.parse(value) as [string, string]

/** What a space is about, and how it looks: a step for each. */
export const SpaceForm = ({
  draft,
  isNew = false,
  id = "new",
  pages = NO_PAGE,
  pending,
  onSave,
}: {
  readonly draft: Pick<
    ReturnType<typeof useDraft<ComposedSpace, unknown>>,
    "value" | "dirty" | "change" | "discard"
  >
  readonly isNew?: boolean
  readonly id?: string
  readonly pages?: Space["pages"]
  readonly pending: boolean
  readonly onSave: () => void
}) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const { value: known } = useLoadable(subjectsAtom)
  const { value: views } = useLoadable(viewsAtom)
  const { value: stores } = useLoadable(storesAtom)
  const ofDaive = useEntriesOfDaive()
  const space = draft.value
  const change = (next: Partial<ComposedSpace>) => draft.change({ ...space, ...next })
  // The same list until what it is made of changes: a picker starts afresh with another one.
  const subjectOptions = useMemo(
    () =>
      (known?.subjects ?? []).map(({ kind, id, name, detail }) => {
        const info = known?.kinds.find((one) => one.id === kind)
        return {
          ...{ value: joined(kind, id), label: name, icon: actionIconOf(info?.icon) },
          description: detail ?? undefined,
          meta: info === undefined ? kind : text(info.name),
        }
      }),
    [known, text],
  )
  const viewOptions = useMemo(
    () =>
      (views ?? [])
        .filter(({ id }) => readSpaceView(id) === null)
        .map(({ store, id, name }) => {
          const info = stores?.find((one) => one.id === store)
          return {
            ...{ value: joined(store, id), label: text(name), icon: actionIconOf(info?.icon) },
            meta: info === undefined ? store : text(info.name),
          }
        }),
    [views, stores, text],
  )
  const nameIn = (options: typeof viewOptions, value: string) =>
    options.find((one) => one.value === value)?.label ?? split(value)[1]
  const subjects = space.subjects.map(({ kind, id }) => joined(kind, id))
  const shown = space.views.map(({ store, view }) => joined(store, view))
  const own = pagesOf(pages)
  const menuOptions = [
    ...own.map(({ key, label, icon }) => ({ key, icon, label: text(label), hint: t("aPage") })),
    ...ofDaive.map(({ href, label, icon }) => ({
      ...{ key: href, icon, label: text(label), hint: t("ofDaive") },
    })),
  ]
  const isEmpty = subjects.length + shown.length === 0
  const count = space.count.type === "view" ? joined(space.count.store, space.count.view) : null
  const disabledReason =
    space.name.trim() === ""
      ? t("needsName")
      : space.count.type === "view" && space.count.view === ""
        ? t("needsCountView")
        : undefined
  return (
    <GuidedForm
      isNew={isNew}
      createLabel={t("create")}
      closeHref={isNew ? "/spaces" : spaceHref(id)}
      dirty={draft.dirty}
      pending={pending}
      disabledReason={disabledReason}
      onSave={onSave}
      onDiscard={draft.discard}
      aside={
        <PreviewCard title={t("preview")} icon={Orbit}>
          <div className="mb-4 flex items-center gap-3">
            <SpaceButton
              label={space.name || t("newSpace")}
              href={spaceHref(id)}
              icon={actionIconOf(space.icon)}
              color={space.color}
            />
            <span className="min-w-0 truncate text-body font-medium text-primary">
              {space.name || t("newSpace")}
            </span>
          </div>
          <Steps>
            <Step number={1} title={t("about")} muted={isEmpty}>
              {isEmpty
                ? t("aboutNothing")
                : [
                    ...space.subjects.map(
                      ({ kind, id }) =>
                        subjectOptions.find(({ value }) => value === joined(kind, id))?.label ?? id,
                    ),
                    ...shown.map((value) => nameIn(viewOptions, value)),
                  ].join(", ")}
            </Step>
            <Step number={2} title={t("whoFollows")}>
              {t("whoFollowsHint")}
            </Step>
            <Step number={3} title={t("kept")}>
              {t("keptHint")}
            </Step>
          </Steps>
        </PreviewCard>
      }
      steps={[
        {
          id: "about",
          title: t("stepAbout"),
          description: t("stepAboutHint"),
          summary: space.name,
          sections: [
            {
              ...{ id: "name", icon: Tag, title: t("name"), description: t("nameHint") },
              status: space.name.trim() === "" ? "pending" : "done",
              children: (
                <Field label={t("name")} required>
                  {({ id }) => (
                    <Input
                      id={id}
                      autoFocus={isNew}
                      value={space.name}
                      placeholder={t("nameExample")}
                      onChange={(event) => change({ name: event.target.value })}
                    />
                  )}
                </Field>
              ),
            },
            {
              ...{ id: "subjects", icon: Orbit, title: t("subjects") },
              description: t("subjectsHint"),
              status: subjects.length === 0 ? "empty" : "done",
              children: (
                <Combobox
                  multiple
                  aria-label={t("subjects")}
                  placeholder={t("pickSubjects")}
                  emptyText={t("noSubject")}
                  value={subjects}
                  options={subjectOptions}
                  labelOf={(value) => split(value)[1]}
                  onChange={(values) => {
                    const next = values.map(split).map(([kind, id]) => ({ kind, id }))
                    const [first] = next
                    const name = subjectOptions.find(({ value }) => value === values[0])?.label
                    // The first one names it, until I do.
                    const isUnnamed = space.name.trim() === "" && first !== undefined
                    change({ subjects: next, ...(isUnnamed && name !== undefined ? { name } : {}) })
                  }}
                />
              ),
            },
            {
              ...{ id: "views", icon: ListFilter, title: t("views"), description: t("viewsHint") },
              optional: true,
              status: shown.length === 0 ? "empty" : "done",
              children: (
                <Combobox
                  multiple
                  aria-label={t("views")}
                  placeholder={t("pickViews")}
                  value={shown}
                  options={viewOptions}
                  labelOf={(value) => split(value)[1]}
                  onChange={(values) =>
                    change({
                      views: values.map(split).map(([store, view]) => ({ store, view })),
                    })
                  }
                />
              ),
            },
          ],
        },
        {
          id: "look",
          title: t("stepLook"),
          description: t("stepLookHint"),
          summary: t("stepLookSummary", { count: space.menu.length }),
          sections: [
            {
              ...{ id: "button", icon: Palette, title: t("button"), status: "done" },
              description: t("buttonHint"),
              children: (
                <div className="flex flex-col gap-4">
                  <Field label={t("icon")}>
                    {({ id, labelId }) => (
                      <IconPicker
                        id={id}
                        aria-labelledby={labelId}
                        value={space.icon}
                        onChange={(icon) => change({ icon: icon ?? "play" })}
                      />
                    )}
                  </Field>
                  <Field label={t("color")}>
                    {({ id, labelId }) => (
                      <ButtonColorPicker
                        id={id}
                        aria-labelledby={labelId}
                        value={space.color}
                        onChange={(color) => change({ color })}
                      />
                    )}
                  </Field>
                </div>
              ),
            },
            {
              ...{ id: "count", icon: Hash, title: t("number"), description: t("numberHint") },
              status: space.count.type === "view" && space.count.view === "" ? "pending" : "done",
              children: (
                <div className="flex flex-col gap-3">
                  <Select
                    aria-label={t("number")}
                    value={space.count.type}
                    options={COUNTS.map((value) => ({ value, label: t(`count_${value}`) }))}
                    onChange={(type) => change({ count: countOf(type) })}
                  />
                  {space.count.type === "view" ? (
                    <Combobox
                      aria-label={t("countView")}
                      placeholder={t("pickViews")}
                      value={space.count.view === "" ? null : count}
                      options={viewOptions}
                      onChange={(value) => {
                        const [store, view] = value === null ? ["", ""] : split(value)
                        change({ count: { type: "view", store, view } })
                      }}
                    />
                  ) : null}
                </div>
              ),
            },
            {
              ...{ id: "menu", icon: Menu, title: t("menu"), description: t("menuHint") },
              status: space.menu.length === 0 ? "empty" : "done",
              children: (
                <MenuEditor
                  aria-label={t("menu")}
                  options={menuOptions}
                  value={space.menu}
                  onChange={(menu) => change({ menu })}
                  empty={t("menuEmpty")}
                  fixed={[{ key: SETTINGS_PAGE, label: t("settings"), icon: Settings }]}
                />
              ),
            },
          ],
        },
      ]}
    />
  )
}

const countOf = (type: SpaceCount["type"]): SpaceCount =>
  type === "view" ? { type, store: "", view: "" } : { type }
