import type { SchemaFields as Inputs } from "@daive/sdk/schema"
import { descriptorsOf, filledIn, schemasAtom, useLoadable } from "@daive/sdk/web"
import { Field, SchemaFields, Select } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import type { Schema } from "effect"
import type { EventType, Hook } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { takenBy } from "../../shared/taken.ts"
import { pathsOf, taking } from "./hookInputs.ts"

/** A list whose options cannot be empty: nothing of an event is called that. */
const WRITTEN = "*"

/** What starts is given this: written here, or taken from the event. */
export const HookInputs = ({
  fields,
  type,
  values,
  onChange,
}: {
  readonly fields: Inputs
  readonly type: EventType | undefined
  readonly values: Hook["start"]["inputs"]
  readonly onChange: (values: Hook["start"]["inputs"]) => void
}) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { value: schemas = {} } = useLoadable(schemasAtom)
  const labelOf = (path: string) => {
    const field = type?.fields.find(({ name }) => `data.${name}` === path)
    return path === "title"
      ? t("eventTitle")
      : path === "href"
        ? t("eventLink")
        : field === undefined
          ? path
          : text(field.label)
  }
  return (
    <div className="flex flex-col gap-4">
      {fields.map((field) => {
        const { name, label = name } = field
        const taken = takenBy(values[name])
        const paths = pathsOf(type)
        const { [name]: _, ...others } = values
        return (
          <div key={name} className="flex flex-col gap-2">
            <Field label={t("inputFrom", { name: label })} required={field.required}>
              {({ id }) => (
                <Select
                  id={id}
                  size="sm"
                  className="max-w-md"
                  value={taken ?? WRITTEN}
                  options={[
                    { value: WRITTEN, label: t("writtenHere") },
                    // One it does not offer, written by hand, stays.
                    ...[...new Set([...paths, ...(taken === null ? [] : [taken])])].map((path) => ({
                      value: path,
                      label: labelOf(path),
                      group: t("fromEvent"),
                    })),
                  ]}
                  onChange={(path) =>
                    onChange(path === WRITTEN ? others : { ...others, [name]: taking(path) })
                  }
                />
              )}
            </Field>
            {taken === null ? (
              <SchemaFields
                fields={descriptorsOf([field], schemas)}
                values={values}
                onChange={(_name, value) =>
                  onChange({
                    ...others,
                    // What is emptied is not given, rather than given empty.
                    ...(filledIn([{ ...field, required: false }], {
                      [name]: value,
                    }) as Record<string, Schema.Json>),
                  })
                }
              />
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
