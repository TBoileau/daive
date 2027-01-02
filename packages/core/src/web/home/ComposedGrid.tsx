import type { TemplateInfo, TemplateValues } from "@daive/sdk/plugin"
import { TemplateForm, templatesAtom, useLoadable } from "@daive/sdk/web"
import { Button, IconButton, Menu, TemplateGrid, toast } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import type { GridPlace } from "@daive/ui/model"
import { Check, EllipsisVertical, Pencil, SlidersHorizontal, X } from "lucide-react"
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react"
import type { HomeTemplate } from "../../shared/home.ts"
import { TemplateMessages } from "../../shared/templateMessages.ts"
import { asksContent } from "./TemplateChoice.tsx"

const LEAST = { w: 1, h: 1 }

/** What is done to the templates of a page. Each says whether it was done. */
export interface GridActions {
  readonly arrange: (places: ReadonlyArray<GridPlace>) => Promise<boolean>
  readonly takeOff: (id: string) => Promise<boolean>
  readonly putBack: (id: string) => Promise<boolean>
  readonly setInputs: (id: string, inputs: TemplateValues) => Promise<boolean>
  readonly saving: boolean
}

/** Takes what is placed into my hands, then out of them. */
export const ArrangeButton = ({
  editing,
  onChange,
}: {
  readonly editing: boolean
  readonly onChange: (editing: boolean) => void
}) => {
  const t = useT(TemplateMessages)
  return (
    <Button
      icon={editing ? Check : Pencil}
      variant={editing ? "primary" : "secondary"}
      onClick={() => onChange(!editing)}
    >
      {t(editing ? "done" : "edit")}
    </Button>
  )
}

/** A page made of templates: each where I put it, with what I chose for it. */
export const ComposedGrid = ({
  templates,
  actions: { arrange, takeOff, putBack, setInputs, saving },
  editing,
  draw,
  valuesOf = ({ inputs }) => inputs,
  ...aria
}: {
  readonly templates: ReadonlyArray<HomeTemplate>
  readonly actions: GridActions
  readonly editing: boolean
  /** One of them, with the menu this page gives it. */
  readonly draw: (one: HomeTemplate, info: TemplateInfo | undefined, menu: ReactNode) => ReactNode
  /** What it shows, as the form to change it says it. */
  readonly valuesOf?: (one: HomeTemplate, info: TemplateInfo) => TemplateValues
  readonly "aria-label": string
}) => {
  const t = useT(TemplateMessages)
  const text = useText()
  const { value: all } = useLoadable(templatesAtom)
  // Shown where I put them at once, until the server says something else than what I did last.
  const [moved, setMoved] = useState<{
    readonly places: ReadonlyArray<GridPlace>
    /** What was read when the server had it; `null` while it does not. */
    readonly since: ReadonlyArray<HomeTemplate> | null
  } | null>(null)
  const moves = useRef(0)
  const latest = useRef(templates)
  latest.current = templates
  const [changed, setChanged] = useState<HomeTemplate | null>(null)
  const byId = useMemo(() => new Map(templates.map((one) => [one.id, one])), [templates])
  const infoOf = useCallback(
    (id: string) => all?.find((one) => one.id === byId.get(id)?.template),
    [all, byId],
  )
  const nameOf = (id: string) => {
    const name = infoOf(id)?.name ?? byId.get(id)?.name
    return name === undefined ? id : text(name)
  }
  const remove = async (id: string) => {
    const name = nameOf(id)
    if (!(await takeOff(id))) return
    toast({
      tone: "neutral",
      title: t("takenOff", { name }),
      action: { label: t("undo"), onClick: () => void putBack(id) },
    })
  }
  const renderItem = useCallback(
    (id: string) => {
      const one = byId.get(id)
      if (one === undefined) return null
      const info = infoOf(id)
      const name = text(info?.name ?? one.name)
      const canChange =
        info !== undefined && Object.keys(info.inputs).length > 0 && !asksContent(info)
      return draw(
        one,
        info,
        <Menu
          align="end"
          trigger={<IconButton icon={EllipsisVertical} size="sm" label={t("menuOf", { name })} />}
          items={[
            ...(canChange
              ? [
                  {
                    ...{ key: "change", label: t("change"), icon: SlidersHorizontal },
                    onSelect: () => setChanged(one),
                  },
                ]
              : []),
            { key: "off", label: t("takeOff"), icon: X, onSelect: () => void remove(id) },
          ]}
        />,
      )
    },
    // `remove` only names it, as `infoOf` does.
    [byId, infoOf, text, t, draw],
  )
  const info = changed === null ? undefined : infoOf(changed.id)
  return (
    <>
      <TemplateGrid
        {...aria}
        places={
          moved !== null && (moved.since ?? templates) === templates ? moved.places : templates
        }
        nameOf={nameOf}
        leastOf={(id) => infoOf(id)?.least ?? LEAST}
        renderItem={renderItem}
        editing={editing}
        onChange={async (places) => {
          moves.current += 1
          const move = moves.current
          setMoved({ places, since: null })
          const done = await arrange(places)
          // I moved another one meanwhile: that one says where they are.
          if (move !== moves.current) return
          setMoved(done ? { places, since: latest.current } : null)
        }}
        onRemove={(id) => void remove(id)}
      />
      <TemplateForm
        key={changed?.id}
        template={info ?? null}
        values={changed === null || info === undefined ? {} : valuesOf(changed, info)}
        submitLabel={t("save")}
        busy={saving}
        onSubmit={async (inputs) => {
          if (changed !== null && (await setInputs(changed.id, inputs))) setChanged(null)
        }}
        onClose={() => setChanged(null)}
      />
    </>
  )
}
