import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  Found,
  navigate,
  RemoveButton,
  RunMenu,
  useDraft,
  useLoadable,
  useRun,
  WorkList,
} from "@daive/sdk/web"
import {
  actionIconOf,
  Banner,
  DataList,
  EmptyState,
  FormActionBar,
  GroupLabel,
  Page,
  PageHeader,
  RelativeTime,
  SchemaFields,
  Section,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { Schema } from "effect"
import { type Item, isToRepair, storeHref } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import type { ListedStore } from "../shared/plugin.ts"
import { storeIdOf } from "../shared/store.ts"
import { client, itemsAtom } from "./client.ts"
import { Leftovers } from "./Leftovers.tsx"
import { ToRepairBadge, WithStore } from "./look.tsx"
import { useItemForm } from "./useItemForm.tsx"

/** An item: its fields, changed in place, and what ran on it. */
export const ItemPage = ({ params }: PageProps) => (
  <WithStore id={params.store}>
    {(store) => <OfStore store={store} id={params.item ?? ""} />}
  </WithStore>
)

const OfStore = ({ store, id }: { readonly store: ListedStore; readonly id: string }) => {
  const t = useT(StoresMessages)
  return (
    <Found
      from={useLoadable(itemsAtom(store.id))}
      errorTitle={t("itemsUnreadable")}
      find={(items) => items.find((one) => one.id === id)}
      missing={<EmptyState icon={actionIconOf(store.icon)} title={t("unknownItem")} />}
    >
      {(item) => <Shown key={id} store={store} item={item} />}
    </Found>
  )
}

const Shown = ({ store, item }: { readonly store: ListedStore; readonly item: Item }) => {
  const t = useT(StoresMessages)
  const { id, version, title, values, createdAt, updatedAt } = item
  const draft = useDraft<Readonly<Record<string, unknown>>, number>(values, version)
  const { drawn, given, fill, filled, wrong, disabledReason } = useItemForm(
    store.fields,
    draft.value,
  )
  const save = useRun(client.mutation("ChangeItem"))
  const remove = useRun(client.mutation("RemoveItem"))
  const ref = { store: storeIdOf(store.id), id }

  const before = fill(values)
  const unfit = new Set(item.problems.map(({ field }) => field))
  // What I did not touch is not sent: what a form does not show of it would be lost.
  const patch = Object.fromEntries(
    store.fields.flatMap(({ name }): ReadonlyArray<[string, Schema.Json]> => {
      const isSame = JSON.stringify(filled[name]) === JSON.stringify(before[name])
      return isSame && !unfit.has(name) ? [] : [[name, filled[name] ?? null]]
    }),
  )
  // A switch that is off repairs what was missing as it is: there is nothing to touch, only to save.
  const repairs = unfit.size > 0 && disabledReason === undefined
  const isShown = (name: string) => unfit.has(name) || draft.value[name] !== values[name]
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[
            { label: t("stores"), href: "/stores" },
            { label: store.name, href: storeHref(store.id) },
          ]}
          title={title}
          documentTitle={title}
          status={isToRepair(item) ? <ToRepairBadge /> : null}
          actions={
            <>
              <RemoveButton
                label={t("removeItem")}
                title={t("removeTitle", { name: title })}
                body={t("removeItemBody")}
                confirmLabel={t("remove")}
                onRemove={async () => {
                  const done = await remove.run({ payload: { store: store.id, id } })
                  if (done !== null) navigate(storeHref(store.id))
                }}
              />
              <RunMenu item={{ ...ref, title }} />
            </>
          }
        />
      }
      aside={
        <div className="flex flex-col gap-4">
          <GroupLabel>{t("details")}</GroupLabel>
          <DataList
            layout="stacked"
            items={[
              { key: t("number"), value: `#${id}` },
              { key: t("added"), value: <RelativeTime at={createdAt} /> },
              { key: t("changed"), value: <RelativeTime at={updatedAt} /> },
            ]}
          />
        </div>
      }
    >
      <div className="flex flex-col gap-8">
        {isToRepair(item) ? <Banner tone="warning">{t("itemToRepair")}</Banner> : null}
        <Leftovers store={store} items={[item]} only={id} />
        <div className="max-w-2xl">
          <SchemaFields
            fields={drawn}
            values={draft.value}
            issues={Object.fromEntries([...wrong].filter(([name]) => isShown(name)))}
            onChange={(name, value) => draft.change({ ...draft.value, [name]: given(value) })}
          />
        </div>
        <FormActionBar
          width="full"
          dirty={draft.dirty || repairs}
          pending={save.pending}
          disabledReason={disabledReason}
          onSave={async () => {
            const written = draft.value
            const done = await save.run({
              payload: { store: store.id, id, was: draft.on, values: patch },
            })
            if (done !== null) draft.settle(written)
          }}
          onDiscard={draft.discard}
        />
        <Section title={t("ran")}>
          <WorkList of={{ item: ref }} aria-label={t("ran")} />
        </Section>
      </div>
    </Page>
  )
}
