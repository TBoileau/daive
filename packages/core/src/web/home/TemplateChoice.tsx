import { canReplace, type TemplateInfo } from "@daive/sdk/plugin"
import {
  TemplateBox,
  TemplateForm,
  TemplateSlot,
  templatesAtom,
  useLoadable,
  usePlaceOnHome,
} from "@daive/sdk/web"
import { actionIconOf, Loadable, TemplatePicker } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useState } from "react"
import { TemplateMessages } from "../../shared/templateMessages.ts"

const NONE: ReadonlyArray<TemplateInfo> = []

/** What nobody but Claude can give it: I cannot place one myself. */
export const asksContent = ({ inputs }: TemplateInfo) =>
  Object.values(inputs).some(({ kind }) => kind === "content")

const canAdd = (one: TemplateInfo) => one.places.includes("home") && !asksContent(one)

/** The first thing of Daive it needs to show anything. */
const needOf = ({ inputs }: TemplateInfo) =>
  Object.values(inputs).find(
    (input) =>
      (input.kind === "reference" || input.kind === "view" || input.kind === "value") &&
      input.optional !== true,
  )

/** Those that show the same thing as `one`, wherever it was put, in another way. */
export const othersFor = (one: TemplateInfo, all: ReadonlyArray<TemplateInfo>) =>
  all.filter(
    (other) =>
      other.id !== one.id &&
      other.id !== one.replacedBy &&
      canReplace(other, one) &&
      // One that leaves out what the first is about would show something else.
      Object.entries(one.inputs).every(
        ([name, { kind }]) => !ABOUT.has(kind) || Object.hasOwn(other.inputs, name),
      ) &&
      one.places.every((place) => other.places.includes(place)),
  )
const ABOUT: ReadonlySet<string> = new Set(["reference", "view", "value", "content"])

/** Those one may pick, each as it looks. */
export const PickTemplate = ({
  title,
  templates,
  onPick,
  onClose,
}: {
  readonly title: string
  /** The dialog is closed without them. */
  readonly templates: ReadonlyArray<TemplateInfo> | null
  readonly onPick: (template: TemplateInfo) => void
  readonly onClose: () => void
}) => {
  const t = useT(TemplateMessages)
  const text = useText()
  const offered = templates ?? NONE
  const byId = (id: string) => offered.find((one) => one.id === id)
  return (
    <TemplatePicker
      open={templates !== null}
      onOpenChange={onClose}
      title={title}
      templates={offered.map((one) => {
        const need = needOf(one)
        return {
          ...{ id: one.id, name: text(one.name), description: text(one.description) },
          ...{ icon: actionIconOf(one.icon), from: text(one.from) },
          shows: need === undefined ? undefined : text(need.label),
        }
      })}
      renderPreview={(id) => {
        const one = byId(id)
        if (one === undefined) return null
        const need = needOf(one)
        if (need === undefined) return <TemplateSlot template={id} place="home" />
        return (
          <TemplateBox
            title={text(one.name)}
            icon={actionIconOf(one.icon)}
            state={Loadable.ready(need)}
            errorTitle=""
          >
            {({ label }) => (
              <p className="text-body text-secondary">{t("previewNeeds", { what: text(label) })}</p>
            )}
          </TemplateBox>
        )
      }}
      onPick={(id) => {
        const one = byId(id)
        if (one !== undefined) onPick(one)
      }}
    />
  )
}

/** Adds a template to the home page: what it shows is asked first, when it asks for something. */
export const useAddToHome = ({ quiet = false }: { readonly quiet?: boolean } = {}) => {
  const t = useT(TemplateMessages)
  const { value: all = NONE } = useLoadable(templatesAtom)
  const { place, pending } = usePlaceOnHome({ quiet })
  const [picking, setPicking] = useState(false)
  const [asked, setAsked] = useState<TemplateInfo | null>(null)
  const add = (template: TemplateInfo) => {
    setPicking(false)
    if (Object.keys(template.inputs).length > 0) setAsked(template)
    else void place(template.id, {})
  }
  return {
    add,
    pick: () => setPicking(true),
    canAdd,
    dialogs: (
      <>
        <PickTemplate
          title={t("addToHome")}
          templates={
            picking
              ? // One whose place is taken is not offered: the other is.
                all.filter((one) => canAdd(one) && one.replacedBy === null)
              : null
          }
          onPick={add}
          onClose={() => setPicking(false)}
        />
        <TemplateForm
          key={asked?.id}
          template={asked}
          submitLabel={t("add")}
          busy={pending}
          onSubmit={async (inputs) => {
            if (asked !== null && (await place(asked.id, inputs)) !== null) setAsked(null)
          }}
          onClose={() => setAsked(null)}
        />
      </>
    ),
  }
}
