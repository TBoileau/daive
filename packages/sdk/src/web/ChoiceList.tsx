import { GroupLabel, List, type LucideIcon, Row, SearchField, Switch } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { type ReactNode, useState } from "react"
import { hasWords } from "../work/index.ts"
import { SdkMessages } from "./messages.ts"

export interface Choice {
  readonly value: string
  readonly label: string
  readonly description?: string | undefined
  readonly icon?: LucideIcon | undefined
  readonly badges?: ReactNode
  /** What it is listed under. */
  readonly group?: string | undefined
}

/** From this many, a field searches them. */
const SEARCH_FROM = 8

/** Chooses several among all there are, each said in full: a row and a switch. */
export const ChoiceList = ({
  choices: read,
  value,
  onChange,
  empty,
  ...aria
}: {
  /** `undefined` while they are not read: what is chosen cannot be told from what is gone. */
  readonly choices: ReadonlyArray<Choice> | undefined
  readonly value: ReadonlyArray<string>
  readonly onChange: (value: ReadonlyArray<string>) => void
  /** Said when there is nothing to choose. */
  readonly empty: string
  readonly "aria-label": string
}) => {
  const t = useT(SdkMessages)
  const [search, setSearch] = useState("")
  const choices = read ?? []
  // What is chosen and is there no more can still be let go.
  const gone = value.filter((one) => choices.every((choice) => choice.value !== one))
  const all: ReadonlyArray<Choice> = [
    ...choices,
    ...gone.map((one) => ({
      value: one,
      label: one,
      description: read === undefined ? undefined : t("choiceGone"),
    })),
  ]
  const shown = all.filter((one) =>
    hasWords([one.label, one.value, one.description ?? "", one.group ?? ""], search),
  )
  const isGrouped = choices.some(({ group }) => group !== undefined)
  const toggle = (one: string) =>
    onChange(value.includes(one) ? value.filter((kept) => kept !== one) : [...value, one])
  if (read !== undefined && all.length === 0)
    return <p className="text-body text-tertiary">{empty}</p>
  return (
    <div className="overflow-hidden rounded-xl border border-default">
      {all.length < SEARCH_FROM ? null : (
        <div className="flex items-center gap-3 border-b border-subtle bg-sunken/60 p-2">
          <SearchField
            size="sm"
            className="min-w-0 flex-1"
            value={search}
            onChange={setSearch}
            placeholder={t("searchChoices")}
          />
          <span className="shrink-0 pr-1 text-small text-tertiary tabular-nums">
            {t("chosen", { count: value.length })}
          </span>
        </div>
      )}
      <div className="max-h-80 overflow-y-auto">
        {shown.length === 0 ? (
          <p className="px-4 py-6 text-center text-body text-tertiary">{t("noChoice")}</p>
        ) : (
          <List
            variant="plain"
            aria-label={aria["aria-label"]}
            items={shown}
            getKey={(one) => one.value}
            {...(isGrouped
              ? {
                  grouped: ({ group = t("otherChoices") }: Choice) => group,
                  groupLabel: (group: string, _count: number, id: string) => (
                    <GroupLabel id={id} className="px-3.5 pt-3">
                      {group}
                    </GroupLabel>
                  ),
                }
              : {})}
            renderRow={({ value: one, label, description, icon: Icon, badges }) => (
              <Row
                onClick={() => toggle(one)}
                leading={
                  Icon === undefined ? undefined : (
                    <Icon aria-hidden className="size-4 text-tertiary" />
                  )
                }
                title={label}
                badges={badges}
                meta={description}
                controls={
                  <Switch
                    checked={value.includes(one)}
                    label={label}
                    labelHidden
                    onChange={() => toggle(one)}
                  />
                }
              />
            )}
          />
        )}
      </div>
    </div>
  )
}
