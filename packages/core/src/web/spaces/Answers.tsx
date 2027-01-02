import { inputKey, type TemplateInfo, type TemplateInput } from "@daive/sdk/plugin"
import { namedAtom, TemplateForm, templatesAtom, useLoadable, viewsAtom } from "@daive/sdk/web"
import { IconButton, List, Row, Section } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Pencil } from "lucide-react"
import { useState } from "react"
import type { ListedSpace } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { useAnswerInputs } from "./client.ts"

interface Answered {
  readonly key: string
  readonly name: string
  readonly input: TemplateInput
  readonly value: string
  readonly template: TemplateInfo
}

/** What its templates asked and I said once: none of them asks it again, so it is changed here. */
export const Answers = ({ space }: { readonly space: ListedSpace }) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const { value: all = [] } = useLoadable(templatesAtom)
  const { answer, pending } = useAnswerInputs(space.id)
  const [changed, setChanged] = useState<Answered | null>(null)
  const answers = Object.entries(space.answers).flatMap(([key, value]): ReadonlyArray<Answered> => {
    // A template whose plugin is gone asks nothing any more.
    for (const template of all) {
      for (const [name, input] of Object.entries(template.inputs)) {
        if (inputKey(input) === key) return [{ key, name, input, value: String(value), template }]
      }
    }
    return []
  })
  if (answers.length === 0) return null
  return (
    <Section className="mt-6 w-full" title={t("saidTitle")} description={t("saidHint")}>
      <List
        aria-label={t("saidTitle")}
        items={answers}
        getKey={({ key }) => key}
        renderRow={(one) => (
          <Row
            title={text(one.input.label)}
            meta={<Named input={one.input} value={one.value} />}
            controls={
              <IconButton
                icon={Pencil}
                size="sm"
                label={t("changeSaid", { what: text(one.input.label) })}
                onClick={() => setChanged(one)}
              />
            }
          />
        )}
      />
      <TemplateForm
        template={
          changed && {
            ...changed.template,
            name: changed.input.label,
            inputs: { [changed.name]: changed.input },
          }
        }
        values={changed === null ? {} : { [changed.name]: changed.value }}
        description={t("saidOnce", { space: space.name })}
        submitLabel={t("save")}
        busy={pending}
        onSubmit={async (values) => {
          if (changed !== null && (await answer(changed.template, values))) setChanged(null)
        }}
        onClose={() => setChanged(null)}
      />
    </Section>
  )
}

/** What was said, by its name: it is kept by an id. */
const Named = ({ input, value }: Pick<Answered, "input" | "value">) =>
  input.kind === "reference" ? (
    <Cited of={input.of} value={value} />
  ) : input.kind === "view" ? (
    <ViewName id={value} />
  ) : (
    value
  )

const Cited = ({ of, value }: { readonly of: string; readonly value: string }) => {
  const { value: found } = useLoadable(namedAtom(`${of}/${value}`))
  return found?.find(({ id, whole }) => (whole ?? id) === value)?.title ?? value
}

const ViewName = ({ id }: { readonly id: string }) => {
  const text = useText()
  const view = useLoadable(viewsAtom).value?.find((one) => one.id === id)
  return view === undefined ? id : text(view.name)
}
