import { isOfDaive, readInputs, type TemplateValues } from "@daive/sdk/plugin"
import { givenAtom, storesAtom, TemplateForm, useLoadable } from "@daive/sdk/web"
import { chosenIn, filledBy } from "@daive/sdk/work"
import { AsyncContent, Banner, Button, ListSkeleton, Select, toast } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Result } from "effect"
import { SlidersHorizontal } from "lucide-react"
import { useState } from "react"
import type { Catalog } from "../shared/catalog.ts"
import { catalogProblem } from "../shared/catalog.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import { infoOf, type Template } from "../shared/template.ts"
import { PreviewFrame } from "./PreviewFrame.tsx"
import { useStoreData } from "./StoreView.tsx"
import { TemplateView } from "./TemplateView.tsx"

const NO_SPACE = "*"

/** What it looks like now with what Daive holds: for one of my spaces, or with inputs I choose. */
export const StorePreview = ({
  value,
  catalog,
}: {
  readonly value: Template
  readonly catalog: Catalog
}) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { value: spaces = [] } = useLoadable(givenAtom)
  const { value: stores } = useLoadable(storesAtom)
  const [picked, setPicked] = useState<string | null>(null)
  const [chosen, setChosen] = useState<TemplateValues>({})
  const [asking, setAsking] = useState(false)
  const space = spaces.find(({ id }) => id === (picked ?? spaces[0]?.id))
  const info = infoOf("", value, catalog)
  const filled = filledBy(space ?? NOBODY, info, chosen).given
  // Without a space, no view is that of one.
  const given = Object.fromEntries(
    Object.entries(filled).filter(
      ([name]) => space !== undefined || info.inputs[name]?.kind !== "view" || name in chosen,
    ),
  )
  const missing = catalog.inputs.filter(
    (input) => isOfDaive(input) && input.optional !== true && !given[input.name],
  )
  const values = Result.getOrNull(readInputs(info.inputs, given))
  const problem = stores === undefined ? null : catalogProblem(catalog, stores)
  return (
    <>
      <PreviewFrame
        actions={
          <>
            <Select
              size="sm"
              aria-label={t("previewIn")}
              value={space?.id ?? NO_SPACE}
              options={[
                { value: NO_SPACE, label: t("previewNowhere") },
                ...spaces.map(({ id, name }) => ({ value: id, label: name })),
              ]}
              onChange={setPicked}
            />
            {catalog.inputs.length === 0 ? null : (
              <Button size="sm" icon={SlidersHorizontal} onClick={() => setAsking(true)}>
                {t("previewInputs")}
              </Button>
            )}
          </>
        }
      >
        {problem !== null ? (
          <Banner tone="danger">{text(problem)}</Banner>
        ) : missing.length > 0 || values === null ? (
          <Banner tone="info">
            {t("previewMisses", {
              what: missing.map(({ label, name }) => label || name).join(", "),
            })}
          </Banner>
        ) : (
          <Filled value={value} catalog={catalog} values={values} />
        )}
      </PreviewFrame>
      <TemplateForm
        template={asking ? info : null}
        values={given}
        description={t("previewInputsHint")}
        submitLabel={t("previewShow")}
        onSubmit={(next) => {
          // What the space says is that of the next one I look at.
          setChosen(space === undefined ? next : chosenIn(space, info, next))
          setAsking(false)
        }}
        onClose={() => setAsking(false)}
      />
    </>
  )
}

const NOBODY = { id: "", about: [], answers: {} }

const Filled = ({
  value,
  catalog,
  values,
}: {
  readonly value: Template
  readonly catalog: Catalog
  readonly values: TemplateValues
}) => {
  const t = useT(TemplatesMessages)
  const { state, retry } = useStoreData(catalog, values)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("itemsUnreadable")}
      onRetry={retry}
    >
      {({ data, fields }) => (
        <TemplateView
          template={{ ...value, fields }}
          data={data}
          // What it shows is real: it is not where something is changed by trying.
          onAct={(action) => toast({ title: t("previewAct", { action }) })}
        />
      )}
    </AsyncContent>
  )
}
