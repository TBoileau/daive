import { type ReactNode, useEffect, useId, useState } from "react"
import { SchemaFields, type SchemaFieldsProps } from "../forms/SchemaFields.tsx"
import { emptyValueOf, isEmpty } from "../forms/schema.ts"
import { useT } from "../internal/i18n.tsx"
import { useWords } from "../internal/text.tsx"
import { ComponentsMessages } from "../messages.ts"
import { Dialog } from "../overlay/Dialog.tsx"
import { Button } from "../primitives/Button.tsx"

type Values = Readonly<Record<string, unknown>>

export interface TemplateInputsProps
  extends Pick<SchemaFieldsProps, "fields" | "issues" | "browse"> {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** The name of the template. */
  readonly title: ReactNode
  readonly description?: ReactNode
  /** What it shows now; what a place gives by itself is there already. */
  readonly values: Values
  /** Adds it, or changes what it shows. */
  readonly submitLabel: ReactNode
  readonly onSubmit: (values: Values) => void
  /** It is being saved. */
  readonly busy?: boolean | undefined
}

/**
 * What a template shows: the fields it asks for, each with the field of its type. What I typed is
 * forgotten once it closes: one that stays open for another template takes its `key`.
 */
export const TemplateInputs = ({
  open,
  onOpenChange,
  title,
  description,
  fields,
  values: given,
  issues,
  browse,
  submitLabel,
  onSubmit,
  busy = false,
}: TemplateInputsProps) => {
  const t = useT(ComponentsMessages)
  const words = useWords()
  const form = useId()
  const [changed, setChanged] = useState<Values>({})
  useEffect(() => {
    if (!open) setChanged({})
  }, [open])
  // A switch nobody touched says no: it is drawn so.
  const starts = Object.fromEntries(
    fields.filter(({ required }) => required).map((one) => [one.name, emptyValueOf(one)]),
  )
  const values = { ...starts, ...given, ...changed }
  const missing = fields.find(({ name, required }) => required && isEmpty(values[name]))
  const missed = missing === undefined ? null : words(missing.label)
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      dirty={Object.keys(changed).length > 0}
      footer={
        <Button
          type="submit"
          form={form}
          variant="primary"
          pending={busy}
          disabledReason={
            missing === undefined
              ? undefined
              : t("templateMissing", { name: typeof missed === "string" ? missed : missing.name })
          }
        >
          {submitLabel}
        </Button>
      }
    >
      <form
        id={form}
        onSubmit={(event) => {
          event.preventDefault()
          // A form in a page of forms: this one alone is sent.
          event.stopPropagation()
          if (missing === undefined) onSubmit(values)
        }}
      >
        <SchemaFields
          fields={fields}
          values={values}
          onChange={(name, value) => setChanged((before) => ({ ...before, [name]: value }))}
          {...(issues === undefined ? {} : { issues })}
          browse={browse}
        />
      </form>
    </Dialog>
  )
}
