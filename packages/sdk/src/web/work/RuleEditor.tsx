import { ConditionEditor, conditionIsWhole, SchemaFields, Select } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { initialOf, type SettingValue } from "../../plugin/index.ts"
import type { RuleKindInfo, StoreInfo, WorkspaceRule } from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"
import { descriptorsOfForm } from "./descriptors.ts"
import { useDrawnFields } from "./useDrawnFields.ts"

/** A list whose options cannot be empty: no kind is called that. */
const FILTER = "*"

export interface RuleEditorProps {
  readonly rule: WorkspaceRule
  readonly onChange: (rule: WorkspaceRule) => void
  /** The store of the items it is about. */
  readonly store: StoreInfo
  /** Those plugins bring, for any store. */
  readonly kinds: ReadonlyArray<RuleKindInfo>
}

/** It says something: one without a condition would take every item. */
export const ruleIsWhole = (rule: WorkspaceRule) =>
  rule.type === "kind" || rule.conditions.some(conditionIsWhole)

/** Which items of a store belong to a workspace: conditions on them, or a rule of a plugin. */
export const RuleEditor = ({ rule, onChange, store, kinds }: RuleEditorProps) => {
  const t = useT(SdkMessages)
  const text = useText()
  const fields = useDrawnFields(store.fields)
  const offered = kinds.filter((kind) => kind.store === store.id)
  const kind = rule.type === "kind" ? offered.find(({ id }) => id === rule.kind) : undefined
  const pick = (id: string) => {
    const next = offered.find((one) => one.id === id)
    onChange(
      next === undefined
        ? { type: "filter", store: store.id, conditions: [] }
        : {
            type: "kind",
            store: store.id,
            kind: next.id,
            values: Object.fromEntries(
              Object.entries(next.form).flatMap(([name, setting]) => {
                const initial = initialOf(setting)
                return initial === null ? [] : [[name, initial]]
              }),
            ),
          },
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {offered.length === 0 ? null : (
        <Select
          aria-label={t("ruleType")}
          value={rule.type === "filter" ? FILTER : rule.kind}
          onChange={pick}
          options={[
            { value: FILTER, label: t("ruleFilter", { items: text(store.name) }) },
            ...offered.map(({ id, name }) => ({ value: id, label: text(name) })),
          ]}
        />
      )}
      {rule.type === "filter" ? (
        <ConditionEditor
          aria-label={t("ruleConditions")}
          fields={fields}
          conditions={rule.conditions}
          onChange={(conditions) => onChange({ ...rule, conditions })}
        />
      ) : kind === undefined ? null : (
        <>
          {kind.help === undefined ? null : (
            <p className="text-small text-secondary">{text(kind.help)}</p>
          )}
          <SchemaFields
            fields={descriptorsOfForm(kind.form)}
            values={rule.values}
            onChange={(name, value) =>
              onChange({ ...rule, values: { ...rule.values, [name]: value as SettingValue } })
            }
          />
        </>
      )}
    </div>
  )
}
