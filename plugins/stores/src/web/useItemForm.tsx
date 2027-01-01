import type { SchemaFields } from "@daive/sdk/schema"
import { descriptorsOf, filledIn, isUnfinished, schemasAtom, useLoadable } from "@daive/sdk/web"
import { useT } from "@daive/ui/i18n/react"
import { checkerOf, type Values } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import { nameOf, useProblemWords } from "./look.tsx"

/** What empties a choice: its list has no option without a value. */
const NO_CHOICE = "$none"

/** The form of an item: how it is drawn, what it gives, and what is wrong with that. */
export const useItemForm = (fields: SchemaFields, values: Readonly<Record<string, unknown>>) => {
  const t = useT(StoresMessages)
  const words = useProblemWords()
  const { value: schemas = {} } = useLoadable(schemasAtom)
  const drawn = descriptorsOf(fields, schemas).map((field) =>
    field.kind === "select" && !field.required
      ? { ...field, options: [...field.options, { value: NO_CHOICE, label: t("noChoice") }] }
      : field,
  )
  const fill = (given: Readonly<Record<string, unknown>>) =>
    // A form gives JSON.
    filledIn(fields, given, drawn) as Values
  const filled = fill(values)
  const wrong = new Map([
    ...checkerOf(
      fields,
      schemas,
    )(filled).problems.map((problem) => [problem.field, words(problem)] as const),
    // It would be kept as the text that was typed.
    ...fields
      .filter((field) => isUnfinished(field, filled))
      .map(({ name }) => [name, t("notJson")] as const),
  ])
  const first = fields.find(({ name }) => wrong.has(name))
  return {
    drawn,
    /** What a field gives once it is changed. */
    given: (value: unknown) => (value === NO_CHOICE ? null : value),
    fill,
    filled,
    wrong,
    disabledReason: first === undefined ? undefined : `${nameOf(first)}: ${wrong.get(first.name)}`,
  }
}
