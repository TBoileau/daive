import type { SchemaField } from "@daive/sdk/schema"
import { Found, useLoadable } from "@daive/sdk/web"
import { Chip, EmptyState, StatusBadge } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Database, Wrench } from "lucide-react"
import type { ReactNode } from "react"
import type { Item, OwnStore, Values } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import type { ListedStore } from "../shared/plugin.ts"
import { ownStoresAtom } from "./client.ts"

export const nameOf = ({ name, label }: SchemaField) => label || name

export const ToRepairBadge = ({ count }: { readonly count?: number }) => {
  const t = useT(StoresMessages)
  return (
    <StatusBadge
      tone="warning"
      icon={Wrench}
      label={count === undefined ? t("toRepair") : t("countToRepair", { count })}
    />
  )
}

/** The store an address names, once it is read. */
export const WithStore = ({
  id,
  children,
}: {
  readonly id: string | undefined
  readonly children: (store: ListedStore) => ReactNode
}) => {
  const t = useT(StoresMessages)
  return (
    <Found
      from={useLoadable(ownStoresAtom)}
      errorTitle={t("unreadable")}
      find={({ stores }) => stores.find((one) => one.id === id)}
      missing={<EmptyState icon={Database} title={t("unknownStore")} />}
    >
      {children}
    </Found>
  )
}

/** Says what is wrong with a field, for who fills it in. */
export const useProblemWords = () => {
  const t = useT(StoresMessages)
  return ({ expected, held }: Pick<Item["problems"][number], "expected" | "held">) =>
    expected === null ? t("missing") : t("wrong", { expected, held })
}

const LONG = 60

/** The values a row shows beside the title: those that read at a glance, in the order of the fields. */
export const glanceOf = ({ fields }: OwnStore, title: string | undefined, values: Values) =>
  fields
    .flatMap((field): ReadonlyArray<ReactNode> => {
      const value = values[field.name]
      if (field.name === title || value === undefined) return []
      switch (field.type.kind) {
        case "choice":
          return typeof value === "string" ? [<Chip key={field.name}>{value}</Chip>] : []
        case "boolean":
          return value === true ? [<Chip key={field.name}>{nameOf(field)}</Chip>] : []
        case "text":
        case "url":
          return [
            typeof value === "string" && value.length > LONG
              ? `${value.slice(0, LONG)}…`
              : String(value),
          ]
        case "date":
        case "number":
          // Alone, it does not say what it is.
          return [`${nameOf(field)} ${value}`]
        case "list":
          return Array.isArray(value) && value.every((one) => typeof one === "string")
            ? value.map((one) => <Chip key={`${field.name}:${one}`}>{one}</Chip>)
            : []
        default:
          return []
      }
    })
    .slice(0, 6)
