import {
  AlignLeft,
  Braces,
  Calendar,
  ChevronRight,
  CodeXml,
  Hash,
  Link,
  List,
  ListChecks,
  Plus,
  Shapes,
  ToggleLeft,
  Trash2,
  Type,
} from "lucide-react"
import { type ReactNode, useEffect, useEffectEvent, useId, useState } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { Button } from "../primitives/Button.tsx"
import { Checkbox } from "../primitives/Checkbox.tsx"
import { Combobox } from "../primitives/Combobox.tsx"
import { IconButton } from "../primitives/IconButton.tsx"
import { Input } from "../primitives/Input.tsx"
import { SegmentedControl } from "../primitives/SegmentedControl.tsx"
import { Select } from "../primitives/Select.tsx"
import { TagsInput } from "../primitives/TagsInput.tsx"
import type { LucideIcon } from "../types.ts"
import { Field } from "./Field.tsx"
import { JsonField, type JsonProblem } from "./JsonField.tsx"
import {
  freeName,
  MAX_DEPTH,
  nameProblems,
  type SchemaField,
  type SchemaKind,
  type SchemaType,
  typeOfKind,
} from "./schemaTypes.ts"

const KINDS = [
  { kind: "text", word: "typeText", icon: Type },
  { kind: "markdown", word: "typeMarkdown", icon: AlignLeft },
  { kind: "number", word: "typeNumber", icon: Hash },
  { kind: "boolean", word: "typeBoolean", icon: ToggleLeft },
  { kind: "date", word: "typeDate", icon: Calendar },
  { kind: "url", word: "typeUrl", icon: Link },
  { kind: "choice", word: "typeChoice", icon: ListChecks },
  { kind: "list", word: "typeList", icon: List },
  { kind: "object", word: "typeObject", icon: Braces },
  { kind: "ref", word: "typeRef", icon: Shapes },
  { kind: "json", word: "typeJson", icon: CodeXml },
] as const satisfies ReadonlyArray<{
  readonly kind: SchemaKind
  readonly word: string
  readonly icon: LucideIcon
}>

/** The same schema as a text: what it is written as, and what a text says. */
export interface SchemaByHand {
  readonly print: (fields: ReadonlyArray<SchemaField>) => string
  readonly read: (
    text: string,
  ) =>
    | { readonly fields: ReadonlyArray<SchemaField> }
    | { readonly problems: ReadonlyArray<JsonProblem> }
}

export interface SchemaEditorProps {
  readonly fields: ReadonlyArray<SchemaField>
  readonly onChange: (fields: ReadonlyArray<SchemaField>) => void
  /** The schemas a field may be of, by name. Without any, none is offered. */
  readonly schemas?: ReadonlyArray<{ readonly value: string; readonly label: string }> | undefined
  /** Lets it be written as JSON too. */
  readonly byHand?: SchemaByHand | undefined
  /** The JSON does not read: `fields` are not what is written, and saving them would lose it. */
  readonly onUnread?: ((unread: boolean) => void) | undefined
  /** Said while it has no field. */
  readonly empty?: ReactNode
  readonly addLabel?: string | undefined
  readonly disabled?: boolean | undefined
  /** What it describes: "Inputs". */
  readonly "aria-label": string
  readonly className?: string | undefined
}

/** The fields of something, described by a person: a row each, opened on its details, or as JSON. */
export const SchemaEditor = ({
  fields,
  onChange,
  schemas = [],
  byHand,
  onUnread,
  empty,
  addLabel,
  disabled = false,
  className,
  ...aria
}: SchemaEditorProps) => {
  const t = useT(ComponentsMessages)
  const [written, setWritten] = useState<string | null>(null)
  /** The fields the text was last written from, or read into. */
  const [known, setKnown] = useState(fields)
  if (fields !== known) {
    setKnown(fields)
    // Changed from outside: the text follows. The same ones again leave it as it was typed.
    if (written !== null && byHand !== undefined && byHand.print(fields) !== byHand.print(known)) {
      setWritten(byHand.print(fields))
    }
  }
  const read = written === null || byHand === undefined ? null : byHand.read(written)
  const problems = read !== null && "problems" in read ? read.problems : []
  const unread = problems.length > 0
  const tell = useEffectEvent((next: boolean) => onUnread?.(next))
  useEffect(() => tell(unread), [unread])
  return (
    // biome-ignore lint/a11y/useSemanticElements: a part of a form that has its own fieldsets.
    <div
      role="group"
      aria-label={aria["aria-label"]}
      className={cx("flex min-w-0 flex-col gap-3", className)}
    >
      {byHand === undefined ? null : (
        <SegmentedControl
          size="sm"
          className="self-end"
          aria-label={t("schemaMode")}
          value={written === null ? "fields" : "json"}
          onChange={(mode) => {
            if (mode === "json") setWritten(byHand.print(fields))
            // What does not read stays: going back would lose it without a word.
            else if (problems.length === 0) setWritten(null)
          }}
          options={[
            {
              value: "fields",
              label: t("schemaFields"),
              ...(problems.length === 0 ? {} : { disabled: true, hint: t("schemaUnread") }),
            },
            { value: "json", label: "JSON" },
          ]}
        />
      )}
      {written === null || byHand === undefined ? (
        <Fields
          fields={fields}
          onChange={onChange}
          schemas={schemas}
          depth={0}
          empty={empty}
          addLabel={addLabel}
          disabled={disabled}
        />
      ) : (
        <JsonField
          aria-label={aria["aria-label"]}
          value={written}
          problems={problems}
          invalid={problems.length > 0}
          minLines={10}
          readOnly={disabled}
          onChange={(text) => {
            setWritten(text)
            const next = byHand.read(text)
            if (!("fields" in next)) return
            setKnown(next.fields)
            onChange(next.fields)
          }}
        />
      )}
    </div>
  )
}

interface FieldsProps {
  readonly fields: ReadonlyArray<SchemaField>
  readonly onChange: (fields: ReadonlyArray<SchemaField>) => void
  readonly schemas: NonNullable<SchemaEditorProps["schemas"]>
  readonly depth: number
  readonly empty?: ReactNode
  readonly addLabel?: string | undefined
  readonly disabled: boolean
}

const Fields = ({ fields, onChange, schemas, depth, empty, addLabel, disabled }: FieldsProps) => {
  const t = useT(ComponentsMessages)
  const [open, setOpen] = useState<number | null>(null)
  const problems = nameProblems(fields)
  const replace = (index: number, field: SchemaField) =>
    onChange(fields.map((one, at) => (at === index ? field : one)))
  const remove = (index: number) => {
    setOpen((at) => (at === null || at === index ? null : at > index ? at - 1 : at))
    onChange(fields.filter((_, at) => at !== index))
  }
  const add = () => {
    setOpen(fields.length)
    onChange([
      ...fields,
      { name: freeName(fields, "field"), required: false, type: { kind: "text" } },
    ])
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {fields.length === 0 ? (
        <p className="rounded-xl border border-dashed border-default px-4 py-5 text-center text-small text-secondary">
          {empty ?? t("schemaEmpty")}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-subtle rounded-xl border border-default bg-raised">
          {fields.map((field, index) => (
            <FieldRow
              // Its name changes as it is typed.
              key={index}
              field={field}
              problem={problems[index] ?? null}
              open={open === index}
              onToggle={() => setOpen(open === index ? null : index)}
              onChange={(next) => replace(index, next)}
              onRemove={() => remove(index)}
              schemas={schemas}
              depth={depth}
              disabled={disabled}
            />
          ))}
        </ul>
      )}
      <Button
        size="sm"
        variant="secondary"
        icon={Plus}
        className="self-start"
        disabled={disabled}
        onClick={add}
      >
        {addLabel ?? t("addField")}
      </Button>
    </div>
  )
}

const PROBLEMS = {
  missing: "fieldNameMissing",
  invalid: "fieldNameInvalid",
  twice: "fieldNameTwice",
} as const

const FieldRow = ({
  field,
  problem,
  open,
  onToggle,
  onChange,
  onRemove,
  schemas,
  depth,
  disabled,
}: {
  readonly field: SchemaField
  readonly problem: keyof typeof PROBLEMS | null
  readonly open: boolean
  readonly onToggle: () => void
  readonly onChange: (field: SchemaField) => void
  readonly onRemove: () => void
  readonly schemas: FieldsProps["schemas"]
  readonly depth: number
  readonly disabled: boolean
}) => {
  const t = useT(ComponentsMessages)
  const id = useId()
  const name = field.name === "" ? t("fieldUnnamed") : field.name
  return (
    <li className="@container flex min-w-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 p-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-label={t("fieldDetails", { name })}
          onClick={onToggle}
          className={cx(
            "flex size-7 shrink-0 items-center justify-center rounded-md text-tertiary hover:bg-hover hover:text-primary",
            focusRing,
          )}
        >
          <ChevronRight
            aria-hidden
            className={cx("size-4 transition-transform duration-fast", open && "rotate-90")}
          />
        </button>
        <Input
          value={field.name}
          disabled={disabled}
          invalid={problem !== null}
          aria-label={t("fieldName")}
          aria-describedby={problem === null ? undefined : `${id}-problem`}
          onChange={(event) => onChange({ ...field, name: event.target.value })}
          className="min-w-32 flex-1 font-mono"
        />
        <KindSelect
          type={field.type}
          label={t("fieldType", { name })}
          withSchemas={schemas.length > 0}
          depth={depth}
          disabled={disabled}
          onChange={(type) => onChange({ ...field, type })}
        />
        <Checkbox
          checked={field.required}
          disabled={disabled}
          onChange={(required) => onChange({ ...field, required })}
          label={t("fieldRequired")}
        />
        <IconButton
          icon={Trash2}
          size="sm"
          label={t("removeValue", { value: name })}
          disabled={disabled}
          onClick={onRemove}
        />
      </div>
      {problem === null ? null : (
        <p id={`${id}-problem`} className="px-11 pb-2 text-small text-danger">
          {t(PROBLEMS[problem])}
        </p>
      )}
      <div className="flex flex-col gap-3 pr-3 pl-11 empty:hidden">
        <TypeDetails
          type={field.type}
          name={name}
          schemas={schemas}
          depth={depth}
          disabled={disabled}
          onChange={(type) => onChange({ ...field, type })}
        />
      </div>
      {open ? (
        <div id={id} className="grid gap-3 pr-3 pb-3 pl-11 @[560px]:grid-cols-2">
          <Field label={t("fieldLabel")}>
            {(ids) => (
              <Input
                id={ids.id}
                value={field.label ?? ""}
                disabled={disabled}
                placeholder={field.name}
                onChange={(event) =>
                  onChange({
                    ...field,
                    label: event.target.value === "" ? undefined : event.target.value,
                  })
                }
              />
            )}
          </Field>
          <Field label={t("fieldHelp")}>
            {(ids) => (
              <Input
                id={ids.id}
                value={field.help ?? ""}
                disabled={disabled}
                onChange={(event) =>
                  onChange({
                    ...field,
                    help: event.target.value === "" ? undefined : event.target.value,
                  })
                }
              />
            )}
          </Field>
        </div>
      ) : null}
    </li>
  )
}

const KindSelect = ({
  type,
  label,
  withSchemas,
  depth,
  inList = false,
  disabled,
  onChange,
}: {
  readonly type: SchemaType
  readonly label: string
  readonly withSchemas: boolean
  readonly depth: number
  readonly inList?: boolean
  readonly disabled: boolean
  readonly onChange: (type: SchemaType) => void
}) => {
  const t = useT(ComponentsMessages)
  return (
    <Select
      value={type.kind}
      disabled={disabled}
      aria-label={label}
      className="w-40"
      onChange={(kind) => onChange(typeOfKind(kind, type))}
      options={KINDS.filter(
        ({ kind }) =>
          kind === type.kind ||
          ((kind !== "ref" || withSchemas) &&
            (kind !== "list" || !inList) &&
            (kind !== "object" || depth < MAX_DEPTH)),
      ).map(({ kind, word, icon }) => ({ value: kind, label: t(word), icon }))}
    />
  )
}

/** What a type needs said: the answers of a choice, what a list holds, the fields of an object. */
const TypeDetails = ({
  type,
  name,
  schemas,
  depth,
  disabled,
  onChange,
}: {
  readonly type: SchemaType
  readonly name: string
  readonly schemas: FieldsProps["schemas"]
  readonly depth: number
  readonly disabled: boolean
  readonly onChange: (type: SchemaType) => void
}) => {
  const t = useT(ComponentsMessages)
  switch (type.kind) {
    case "choice":
      return (
        <TagsInput
          className="mb-3"
          aria-label={t("fieldOptions", { name })}
          placeholder={t("fieldOptionsPlaceholder")}
          value={type.options}
          disabled={disabled}
          onChange={(options) => onChange({ kind: "choice", options })}
        />
      )
    case "ref":
      return (
        <Combobox
          className="mb-3"
          aria-label={t("fieldSchema", { name })}
          placeholder={t("fieldSchemaPlaceholder")}
          options={schemas}
          value={type.to === "" ? null : type.to}
          disabled={disabled}
          onChange={(to) => onChange({ kind: "ref", to: to ?? "" })}
        />
      )
    case "list":
      return (
        <div className="mb-3 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-small text-secondary">
            {t("listOf")}
            <KindSelect
              inList
              type={type.of}
              label={t("listOfWhat", { name })}
              withSchemas={schemas.length > 0}
              depth={depth}
              disabled={disabled}
              onChange={(of) => onChange({ kind: "list", of })}
            />
          </div>
          <TypeDetails
            type={type.of}
            name={name}
            schemas={schemas}
            depth={depth}
            disabled={disabled}
            onChange={(of) => onChange({ kind: "list", of })}
          />
        </div>
      )
    case "object":
      return (
        // biome-ignore lint/a11y/useSemanticElements: a part of a form that has its own fieldsets.
        <div role="group" aria-label={name} className="mb-3">
          <Fields
            fields={type.fields}
            schemas={schemas}
            depth={depth + 1}
            disabled={disabled}
            onChange={(fields) => onChange({ kind: "object", fields })}
          />
        </div>
      )
    default:
      return null
  }
}
