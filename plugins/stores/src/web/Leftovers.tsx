import { useRun } from "@daive/sdk/web"
import { Button, ConfirmDialog, List, Menu, Row, Section, toast } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { ArrowRight, Trash2, Unlink } from "lucide-react"
import { useState } from "react"
import { checkerOf, type Item } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import type { ListedStore } from "../shared/plugin.ts"
import { client } from "./client.ts"
import { nameOf } from "./look.tsx"

/** What items hold that their store has no field for any more, and where it may go. */
export const Leftovers = ({
  store,
  items,
  only = null,
}: {
  readonly store: ListedStore
  readonly items: ReadonlyArray<Item>
  /** The item whose page it is on; every item without one. */
  readonly only?: string | null
}) => {
  const t = useT(StoresMessages)
  const repair = useRun(client.mutation("RepairField"))
  const [forgotten, setForgotten] = useState<string | null>(null)
  const names = [...new Set(items.flatMap(({ leftovers }) => leftovers))]
  const holding = (name: string) => items.filter(({ leftovers }) => leftovers.includes(name))
  const put = async (from: string, to: string | null) => {
    const done = await repair.run({ payload: { store: store.id, item: only, from, to } })
    if (done !== null) {
      toast({ tone: "success", title: t("repaired", { count: done.value }) })
    }
  }
  if (names.length === 0) return null
  return (
    <Section title={t("leftovers")} description={t("leftoversHint")}>
      <List
        aria-label={t("leftovers")}
        items={names}
        getKey={(name) => name}
        renderRow={(name) => {
          const held = holding(name)
          const shown = held.slice(0, 3).map(({ values }) => JSON.stringify(values[name]))
          return (
            <Row
              leading={<Unlink aria-hidden className="size-4 text-tertiary" />}
              title={<span className="font-mono text-mono">{name}</span>}
              meta={[
                only === null ? t("countItems", { count: held.length }) : null,
                <span key="held" className="truncate font-mono text-mono-sm">
                  {shown.join(", ")}
                </span>,
              ]}
              controls={
                <Menu
                  align="end"
                  aria-label={`${t("repair")} ${name}`}
                  trigger={
                    <Button size="sm" pending={repair.pending}>
                      {t("repair")}
                    </Button>
                  }
                  items={[
                    ...store.fields
                      .filter((field) => isFree(field.name, name, held, store))
                      .map((field) => ({
                        key: `to:${field.name}`,
                        label: t("putIn", { field: nameOf(field) }),
                        icon: ArrowRight,
                        onSelect: () => void put(name, field.name),
                      })),
                    {
                      key: "forget",
                      label: t("forget"),
                      icon: Trash2,
                      tone: "danger",
                      onSelect: () => setForgotten(name),
                    },
                  ]}
                />
              }
            />
          )
        }}
      />
      <ConfirmDialog
        open={forgotten !== null}
        onOpenChange={() => setForgotten(null)}
        tone="danger"
        title={t("forgetTitle", { name: forgotten ?? "" })}
        body={t("forgetBody", { count: holding(forgotten ?? "").length })}
        confirmLabel={t("remove")}
        onConfirm={async () => {
          if (forgotten !== null) await put(forgotten, null)
        }}
      />
    </Section>
  )
}

/** Whether a field could take what one of `held` has under `from`: others would only be refused. */
const isFree = (
  to: string,
  from: string,
  held: ReadonlyArray<Item>,
  { fields }: Pick<ListedStore, "fields">,
) => {
  const field = fields.filter(({ name }) => name === to)
  const check = checkerOf(field, {})
  return held.some(({ values }) => {
    const value = values[from]
    if (value === undefined || Object.hasOwn(values, to)) return false
    // What another schema describes is for the server to say.
    return field[0]?.type.kind === "ref" || check({ [to]: value }).problems.length === 0
  })
}
