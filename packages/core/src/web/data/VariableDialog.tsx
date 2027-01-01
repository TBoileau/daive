import { readValue, type SchemaType } from "@daive/sdk/schema"
import {
  descriptorsOf,
  filledIn,
  NameField,
  schemasAtom,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import { Button, Dialog, Field, Input, SchemaFields, Select } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Result } from "effect"
import { useState } from "react"
import { DATA_NAME, type Variable } from "../../shared/data.ts"
import { DataMessages } from "../../shared/dataMessages.ts"
import { client } from "./client.ts"

export type NamedVariable = Variable & { readonly name: string; readonly version: string }

const PLAIN = ["text", "markdown", "number", "boolean", "date", "url", "json"] as const
const keyOf = (type: SchemaType) => JSON.stringify(type)

/** A variable: its name once and for all, its type, and its value in the field of that type. */
export const VariableDialog = ({
  variable,
  onClose,
}: {
  /** `null` for a new one. */
  readonly variable: NamedVariable | null
  readonly onClose: () => void
}) => {
  const t = useT(DataMessages)
  const text = useText()
  const { value: schemas = {} } = useLoadable(schemasAtom)
  const { run, pending } = useRun(client.mutation("SaveVariable"))
  const [name, setName] = useState(variable?.name ?? "")
  const [help, setHelp] = useState(variable?.help ?? "")
  const [type, setType] = useState<SchemaType>(variable?.type ?? { kind: "text" })
  const [values, setValues] = useState<Readonly<Record<string, unknown>>>(
    variable === null ? {} : { value: variable.value },
  )
  const types: ReadonlyArray<{ readonly type: SchemaType; readonly label: string }> = [
    ...PLAIN.map((kind) => ({ type: { kind }, label: t(kind) })),
    { type: { kind: "list", of: { kind: "text" } }, label: t("list") },
    ...Object.keys(schemas).map((to) => ({ type: { kind: "ref" as const, to }, label: to })),
  ]
  // One that a form does not offer, a choice for instance, is kept as it is.
  const offered = types.some((one) => keyOf(one.type) === keyOf(type))
    ? types
    : [...types, { type, label: t(type.kind === "choice" ? "choice" : "ownType") }]
  const fields = [{ name: "value", label: t("value"), required: true, type }]
  const drawn = descriptorsOf(fields, schemas)
  const read = readValue(fields, filledIn(fields, values, drawn), schemas)
  const isRight = DATA_NAME.test(name)
  const save = async () => {
    if (Result.isFailure(read)) return
    const { value = null } = read.success
    const done = await run({ payload: { name, help, type, value, was: variable?.version ?? null } })
    if (done !== null) onClose()
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={variable === null ? t("newVariable") : variable.name}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabledReason={
              !isRight
                ? t("nameWrong")
                : Result.isFailure(read)
                  ? text(read.failure.reason)
                  : undefined
            }
            onClick={() => void save()}
          >
            {t(variable === null ? "create" : "save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {variable !== null ? null : (
          <NameField
            label={t("name")}
            help={t("variableNameHint")}
            pattern={DATA_NAME}
            wrong={t("nameWrong")}
            value={name}
            onChange={setName}
          />
        )}
        <Field label={t("help")}>
          {({ id }) => (
            <Input id={id} value={help} onChange={(event) => setHelp(event.target.value)} />
          )}
        </Field>
        <Field label={t("type")}>
          {({ id }) => (
            <Select
              id={id}
              value={keyOf(type)}
              options={offered.map((one) => ({ value: keyOf(one.type), label: one.label }))}
              onChange={(key) => {
                setType(JSON.parse(key) as SchemaType)
                setValues({})
              }}
            />
          )}
        </Field>
        <SchemaFields
          fields={drawn}
          values={values}
          onChange={(field, value) => setValues({ [field]: value })}
        />
      </div>
    </Dialog>
  )
}
