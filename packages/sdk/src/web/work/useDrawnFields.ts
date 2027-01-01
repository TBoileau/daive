import type { ConditionField } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useMemo } from "react"
import { ME, type StoreField } from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"

/** The fields of a store as the filters of `@daive/ui` show them. */
export const useDrawnFields = (
  fields: ReadonlyArray<StoreField>,
): ReadonlyArray<ConditionField> => {
  const t = useT(SdkMessages)
  const text = useText()
  return useMemo(
    () =>
      fields.map(({ label, options, ...field }) => ({
        ...field,
        label: text(label),
        options: options?.map((option) => ({
          value: option.value,
          label: option.value === ME ? t("me") : text(option.label),
        })),
      })),
    [fields, t, text],
  )
}
