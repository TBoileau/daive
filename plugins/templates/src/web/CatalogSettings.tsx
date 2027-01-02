import { canReplace, goesWherever, type TemplateInfo, TemplatePlace } from "@daive/sdk/plugin"
import { ChoiceList, templatesAtom as catalogAtom, useLoadable } from "@daive/sdk/web"
import { Button, Combobox, Field, NumberField, Textarea } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useMemo } from "react"
import { askedLike, type Catalog, catalogId, inputsOf } from "../shared/catalog.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import { MINE } from "../shared/template.ts"

const without = <Name extends keyof Catalog>(catalog: Catalog, name: Name) => {
  const { [name]: _, ...rest } = catalog
  return rest
}
const isGeneric = ({ inputs }: TemplateInfo) =>
  Object.values(inputs).every(({ kind }) => kind !== "content")

/** When it is shown, where, and in the place of which. */
export const CatalogSettings = ({
  id: own,
  catalog,
  onChange,
}: {
  readonly id: string
  readonly catalog: Catalog
  readonly onChange: (catalog: Catalog) => void
}) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { value: all } = useLoadable(catalogAtom)
  const others = useMemo(
    () => (all ?? []).filter((one) => one.draws.name !== MINE && isGeneric(one)),
    [all],
  )
  const other = others.find(({ id }) => id === catalog.insteadOf)
  const options = useMemo(
    () =>
      others.map((one) => ({
        ...{ value: one.id, label: text(one.name), description: one.id, meta: text(one.from) },
      })),
    [others, text],
  )
  const { size = { w: 6, h: 4 }, places = TemplatePlace.literals } = catalog
  const fits = other === undefined || canReplace({ inputs: inputsOf(catalog) }, other)
  const goes = other === undefined || goesWherever({ places }, other)
  return (
    <>
      <Field label={t("when")} help={t("whenHint")}>
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            autosize={{ minRows: 2, maxRows: 6 }}
            value={catalog.when}
            onChange={({ target }) => onChange({ ...catalog, when: target.value })}
          />
        )}
      </Field>
      <Field
        label={t("insteadOf")}
        help={t("insteadOfHint")}
        warning={
          fits ? (
            goes ? undefined : (
              t("insteadOfElsewhere")
            )
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              {t("insteadOfAsksMore")}
              <Button
                size="sm"
                onClick={() => {
                  if (other !== undefined) onChange({ ...catalog, inputs: askedLike(other, text) })
                }}
              >
                {t("takeItsInputs")}
              </Button>
            </span>
          )
        }
      >
        {({ id, describedBy }) => (
          <Combobox
            id={id}
            aria-describedby={describedBy}
            value={catalog.insteadOf ?? null}
            placeholder={t("insteadOfNone")}
            labelOf={(id) => options.find(({ value }) => value === id)?.label ?? id}
            options={options}
            onChange={(next) =>
              onChange(
                next === null || next === catalogId(own)
                  ? without(catalog, "insteadOf")
                  : { ...catalog, insteadOf: next },
              )
            }
          />
        )}
      </Field>
      <Field label={t("places")}>
        {() => (
          <ChoiceList
            aria-label={t("places")}
            empty=""
            value={places}
            choices={TemplatePlace.literals.map((value) => ({
              ...{ value, label: t(`place_${value}`), description: t(`place_${value}Hint`) },
            }))}
            onChange={(next) => {
              const kept = TemplatePlace.literals.filter((place) => next.includes(place))
              onChange(
                kept.length === TemplatePlace.literals.length
                  ? without(catalog, "places")
                  : { ...catalog, places: kept },
              )
            }}
          />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        {(["w", "h"] as const).map((side) => (
          <Field key={side} label={t(`size_${side}`)}>
            {({ id }) => (
              <NumberField
                id={id}
                min={1}
                max={side === "w" ? 12 : 40}
                value={size[side]}
                onChange={(next) =>
                  onChange({ ...catalog, size: { ...size, [side]: next ?? size[side] } })
                }
              />
            )}
          </Field>
        ))}
      </div>
    </>
  )
}
