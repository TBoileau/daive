import { Plus, X } from "lucide-react"
import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { Button } from "../primitives/Button.tsx"
import { Combobox } from "../primitives/Combobox.tsx"
import { IconButton } from "../primitives/IconButton.tsx"
import { Input } from "../primitives/Input.tsx"
import { Select } from "../primitives/Select.tsx"
import { TagsInput } from "../primitives/TagsInput.tsx"
import {
  type Condition,
  type ConditionField,
  type ConditionOperator,
  conditionOn,
  needsValue,
  operatorsOf,
} from "./conditions.ts"

const WORDS = {
  is: "opIs",
  isNot: "opIsNot",
  contains: "opContains",
  notContains: "opNotContains",
  over: "opOver",
  under: "opUnder",
  within: "opWithin",
  before: "opBefore",
  empty: "opEmpty",
  notEmpty: "opNotEmpty",
} as const satisfies Record<ConditionOperator, string>

export interface ConditionEditorProps {
  readonly fields: ReadonlyArray<ConditionField>
  readonly conditions: ReadonlyArray<Condition>
  readonly onChange: (conditions: ReadonlyArray<Condition>) => void
  /** While there is none: "Every issue". */
  readonly empty?: ReactNode
  readonly disabled?: boolean | undefined
  readonly "aria-label": string
  readonly className?: string | undefined
}

/** What must be true, all of it: a field, how it compares, and with what. */
export const ConditionEditor = ({
  fields,
  conditions,
  onChange,
  empty,
  disabled = false,
  className,
  ...aria
}: ConditionEditorProps) => {
  const t = useT(ComponentsMessages)
  const replace = (index: number, condition: Condition) =>
    onChange(conditions.map((one, at) => (at === index ? condition : one)))
  const [first] = fields
  return (
    // biome-ignore lint/a11y/useSemanticElements: a part of a form that has its own fieldsets.
    <div
      role="group"
      aria-label={aria["aria-label"]}
      className={cx("@container flex min-w-0 flex-col gap-2", className)}
    >
      {conditions.length === 0 ? (
        empty === undefined ? null : (
          <p className="text-small text-secondary">{empty}</p>
        )
      ) : (
        <ul className="flex flex-col gap-2">
          {conditions.map((condition, index) => (
            <ConditionRow
              // Two of them may be the same.
              key={index}
              first={index === 0}
              fields={fields}
              condition={condition}
              disabled={disabled}
              onChange={(next) => replace(index, next)}
              onRemove={() => onChange(conditions.filter((_, at) => at !== index))}
            />
          ))}
        </ul>
      )}
      <Button
        size="sm"
        variant="ghost"
        icon={Plus}
        className="self-start"
        disabled={disabled || first === undefined}
        onClick={() => {
          if (first !== undefined) onChange([...conditions, conditionOn(first)])
        }}
      >
        {t("addCondition")}
      </Button>
    </div>
  )
}

const ConditionRow = ({
  first,
  fields,
  condition,
  disabled,
  onChange,
  onRemove,
}: {
  readonly first: boolean
  readonly fields: ReadonlyArray<ConditionField>
  readonly condition: Condition
  readonly disabled: boolean
  readonly onChange: (condition: Condition) => void
  readonly onRemove: () => void
}) => {
  const t = useT(ComponentsMessages)
  const field = fields.find((one) => one.name === condition.field)
  const label = field?.label ?? condition.field
  const operators = field === undefined ? [] : operatorsOf(field)
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-sunken/60 p-2 @[560px]:flex @[560px]:bg-transparent @[560px]:p-0">
      <span className="hidden w-12 shrink-0 text-small text-tertiary @[560px]:block">
        {t(first ? "conditionWhere" : "conditionAnd")}
      </span>
      <Select
        value={field === undefined ? null : field.name}
        // A field that is gone is said, not silently replaced.
        placeholder={condition.field}
        invalid={field === undefined}
        disabled={disabled}
        aria-label={t("conditionField")}
        options={fields.map((one) => ({ value: one.name, label: one.label }))}
        onChange={(name) => {
          const next = fields.find((one) => one.name === name)
          if (next !== undefined && next !== field) onChange(conditionOn(next))
        }}
        className="order-first min-w-0 @[560px]:order-none @[560px]:w-36 @[560px]:shrink-0"
      />
      {field === undefined ? null : (
        <>
          <Select
            value={operators.includes(condition.operator) ? condition.operator : null}
            placeholder={t(WORDS[condition.operator])}
            invalid={!operators.includes(condition.operator)}
            disabled={disabled}
            aria-label={t("conditionOperator", { field: label })}
            options={operators.map((operator) => ({
              value: operator,
              label: t(WORDS[operator]),
            }))}
            onChange={(operator) =>
              onChange({
                ...condition,
                operator,
                values: needsValue(operator) ? condition.values : [],
              })
            }
            className="col-span-2 min-w-0 @[560px]:w-36 @[560px]:shrink-0"
          />
          <div className="col-span-2 min-w-0 empty:hidden @[560px]:flex-1">
            <ConditionValue
              field={field}
              condition={condition}
              disabled={disabled}
              onChange={(values) => onChange({ ...condition, values })}
            />
          </div>
        </>
      )}
      <IconButton
        icon={X}
        size="sm"
        label={t("removeValue", { value: label })}
        disabled={disabled}
        onClick={onRemove}
        className="order-first @[560px]:order-none @[560px]:ml-auto"
      />
    </li>
  )
}

const ConditionValue = ({
  field,
  condition,
  disabled,
  onChange,
}: {
  readonly field: ConditionField
  readonly condition: Condition
  readonly disabled: boolean
  readonly onChange: (values: ReadonlyArray<string>) => void
}) => {
  const t = useT(ComponentsMessages)
  if (!needsValue(condition.operator)) return null
  const label = t("conditionValue", { field: field.label })
  const [value = ""] = condition.values
  if (field.type === "boolean") {
    return (
      <Select
        value={value}
        disabled={disabled}
        aria-label={label}
        options={[
          { value: "true", label: t("yes") },
          { value: "false", label: t("no") },
        ]}
        onChange={(next) => onChange([next])}
      />
    )
  }
  if (field.type === "choice") {
    const options = field.options ?? []
    return (
      <Combobox
        multiple
        value={condition.values}
        disabled={disabled}
        aria-label={label}
        placeholder={t("conditionPick")}
        options={options}
        labelOf={(one) => options.find((option) => option.value === one)?.label ?? one}
        // What an item holds is not always known: one may name it.
        creatable={(query) => query.trim() || null}
        onChange={onChange}
      />
    )
  }
  if (condition.values.length > 1) {
    return (
      <TagsInput
        value={condition.values}
        disabled={disabled}
        aria-label={label}
        onChange={onChange}
      />
    )
  }
  const numeric = field.type === "number" || field.type === "date"
  return (
    <Input
      type={numeric ? "number" : "text"}
      min={field.type === "date" ? 0 : undefined}
      value={value}
      disabled={disabled}
      aria-label={label}
      trailing={field.type === "date" ? t("days") : undefined}
      onChange={(event) => onChange(event.target.value === "" ? [] : [event.target.value])}
    />
  )
}
