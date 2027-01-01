import { conditionIsWhole, type Condition as UiCondition } from "@daive/ui/model"
import { Schema } from "effect"
import { Text } from "../i18n/index.ts"

/** The operators of the filters of `@daive/ui`. */
const ConditionOperator = Schema.Literals([
  "is",
  "isNot",
  "contains",
  "notContains",
  "over",
  "under",
  "within",
  "before",
  "empty",
  "notEmpty",
])

/** One thing that must be true of an item. Several values: one of them is enough. */
export type Condition = UiCondition
export const Condition: Schema.Codec<Condition> = Schema.Struct({
  field: Schema.String,
  operator: ConditionOperator,
  values: Schema.Array(Schema.String),
})
export const Conditions = Schema.Array(Condition)

export const StoreField = Schema.Struct({
  name: Schema.String,
  label: Text,
  /**
   * A `date` is in ms since the epoch. A `choice` may hold several: labels, reviewers, where one
   * that is me is `ME` too.
   */
  type: Schema.Literals(["text", "number", "choice", "date", "boolean"]),
  /** A `choice` of people: I am always one of them. */
  people: Schema.optionalKey(Schema.Boolean),
  options: Schema.optionalKey(Schema.Array(Schema.Struct({ value: Schema.String, label: Text }))),
})
export type StoreField = typeof StoreField.Type

/** What an item holds in a field. */
export const StoreValue = Schema.Union([
  Schema.String,
  Schema.Number,
  Schema.Boolean,
  Schema.Null,
  Schema.Array(Schema.String),
])
export type StoreValue = typeof StoreValue.Type
export const StoreValues = Schema.Record(Schema.String, StoreValue)
export type StoreValues = typeof StoreValues.Type

/** What a person field also holds when it is me: a filter on it stays true whoever reads it. */
export const ME = "@me"

const DAY = 24 * 60 * 60 * 1000

/** The conditions that ask something: one being written asks nothing yet. */
export const saidOf = (conditions: ReadonlyArray<Condition>) => conditions.filter(conditionIsWhole)

const holds = (
  type: StoreField["type"],
  held: StoreValue,
  { operator, values }: Condition,
  now: number,
): boolean => {
  // A choice is picked, not typed: two ids may differ by their case alone.
  const plain = (text: string) => (type === "choice" ? text : text.trim().toLowerCase())
  const all = (Array.isArray(held) ? held : held === null || held === "" ? [] : [held]).map(
    (one: string | number | boolean) => plain(String(one)),
  )
  const wanted = values.map(plain).filter((value) => value !== "")
  const is = () =>
    type === "number"
      ? all.some((one) => wanted.some((value) => Number(one) === Number(value)))
      : all.some((one) => wanted.includes(one))
  const contains = () => all.some((one) => wanted.some((value) => one.includes(value)))
  const compares = (than: (one: number, value: number) => boolean) =>
    typeof held === "number" && wanted.some((value) => than(held, Number(value)))
  switch (operator) {
    case "is":
      return is()
    case "isNot":
      return !is()
    case "contains":
      return contains()
    case "notContains":
      return !contains()
    case "over":
      return compares((one, value) => one > value)
    case "under":
      return compares((one, value) => one < value)
    case "within":
      return compares((one, days) => one >= now - days * DAY && one <= now)
    case "before":
      return compares((one, days) => one < now - days * DAY)
    case "empty":
      return all.length === 0
    case "notEmpty":
      return all.length > 0
  }
}

/**
 * What says whether all of it is true of an item, given how to read its fields. A condition on a field that is no longer there is never
 * true: what a filter starts must not start on everything because a connector was removed.
 */
export const matcherOf = <Field extends StoreField>(
  fields: ReadonlyArray<Field>,
  conditions: ReadonlyArray<Condition>,
  now: number,
) => {
  const asked = saidOf(conditions).map((condition) => ({
    condition,
    field: fields.find(({ name }) => name === condition.field),
  }))
  return (read: (field: Field) => StoreValue): boolean =>
    asked.every(
      ({ condition, field }) =>
        field !== undefined && holds(field.type, read(field), condition, now),
    )
}

/** Whether all of it is true of an item whose fields are read. */
export const matches = (
  fields: ReadonlyArray<StoreField>,
  conditions: ReadonlyArray<Condition>,
  values: StoreValues,
  now: number,
): boolean => matcherOf(fields, conditions, now)(({ name }) => values[name] ?? null)
