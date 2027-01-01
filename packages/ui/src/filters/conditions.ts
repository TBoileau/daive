/** What a condition may be about, as the page declares it. */
export interface ConditionField {
  readonly name: string
  readonly label: string
  readonly type: "text" | "number" | "choice" | "date" | "boolean"
  /** What a `choice` may be: a state, a person, a label. */
  readonly options?: ReadonlyArray<{ readonly value: string; readonly label: string }> | undefined
}

export type ConditionOperator =
  | "is"
  | "isNot"
  | "contains"
  | "notContains"
  | "over"
  | "under"
  | "within"
  | "before"
  | "empty"
  | "notEmpty"

/** One thing that must be true of an item. Several values: one of them is enough. */
export interface Condition {
  readonly field: string
  readonly operator: ConditionOperator
  readonly values: ReadonlyArray<string>
}

const OPERATORS: Readonly<Record<ConditionField["type"], ReadonlyArray<ConditionOperator>>> = {
  text: ["contains", "notContains", "is", "isNot", "empty", "notEmpty"],
  number: ["is", "over", "under", "empty", "notEmpty"],
  choice: ["is", "isNot", "empty", "notEmpty"],
  date: ["within", "before", "empty", "notEmpty"],
  boolean: ["is"],
}

export const operatorsOf = (field: ConditionField): ReadonlyArray<ConditionOperator> =>
  OPERATORS[field.type]

export const needsValue = (operator: ConditionOperator): boolean =>
  operator !== "empty" && operator !== "notEmpty"

/** A condition on `field` as it starts: nothing is asked of the item yet. */
export const conditionOn = (field: ConditionField): Condition => ({
  field: field.name,
  operator: operatorsOf(field)[0] ?? "is",
  values: field.type === "boolean" ? ["true"] : [],
})

/** It says something: one without a value yet filters nothing. */
export const isWhole = (condition: Condition): boolean =>
  !needsValue(condition.operator) || condition.values.some((value) => value.trim() !== "")
