import { actionIconOf, Button, type ButtonProps, IconButton, Menu, toast } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { House, Pin } from "lucide-react"
import { askedBy, inputFor, type TemplateInfo, type TemplateValues } from "../../plugin/index.ts"
import { HOME_HREF } from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"
import { useLoadable, useRun } from "../query.ts"
import { placeOnHomeAtom, templatesAtom } from "../work/client.ts"

/** Puts a template on my home page, and says so unless I am looking at it. */
export const usePlaceOnHome = ({ quiet = false }: { readonly quiet?: boolean } = {}) => {
  const t = useT(SdkMessages)
  const { value: all } = useLoadable(templatesAtom)
  const { run, pending } = useRun(placeOnHomeAtom)
  return {
    pending,
    place: async (template: string, inputs: TemplateValues) => {
      const known = all?.find(({ id }) => id === template)
      const given = known === undefined ? inputs : askedBy(known, inputs)
      const done = await run({ payload: { template, inputs: given } })
      if (done !== null && !quiet) toast({ tone: "success", title: t("onHome"), href: HOME_HREF })
      return done?.value ?? null
    },
  }
}

export interface HomeButtonProps {
  /** What the page shows, by what it is cited by: `issue`, and its id. */
  readonly prefix: string
  readonly id: string
  readonly size?: ButtonProps["size"]
}

/** On the page of something: the templates that show it, to have one on my home page. */
export const HomeButton = ({ prefix, id, size }: HomeButtonProps) => {
  const t = useT(SdkMessages)
  const text = useText()
  const { value: all = [] } = useLoadable(templatesAtom)
  const { place, pending } = usePlaceOnHome()
  const offered = all.flatMap((template: TemplateInfo) => {
    const input = inputFor(template, prefix)
    return input === null || !template.places.includes("home") || template.replacedBy !== null
      ? []
      : [{ template, input }]
  })
  if (offered.length === 0) return null
  return (
    <Menu
      align="end"
      aria-label={t("showOnHome")}
      trigger={
        <Button icon={Pin} variant="secondary" size={size} pending={pending}>
          {t("showOnHome")}
        </Button>
      }
      items={offered.map(({ template: { id: template, name, description, icon }, input }) => ({
        ...{ key: template, label: text(name), description: text(description) },
        icon: actionIconOf(icon),
        onSelect: () => void place(template, { [input]: id }),
      }))}
    />
  )
}

/** In the corner of a template that is shown elsewhere: keeps it on my home page. */
export const KeepOnHome = ({
  template,
  inputs,
}: {
  readonly template: string
  readonly inputs: TemplateValues
}) => {
  const t = useT(SdkMessages)
  const { place, pending } = usePlaceOnHome()
  return (
    <IconButton
      icon={House}
      size="sm"
      label={t("showOnHome")}
      pending={pending}
      onClick={() => void place(template, inputs)}
    />
  )
}
