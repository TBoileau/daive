import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  navigate,
  REACTIVITY,
  RemoveButton,
  schemasAtom,
  useDraft,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import { actionIconOf, Banner, KindIcon, Page, PageHeader } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { checkerOf, type Item, isToRepair, type OwnStore, storeHref } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import type { ListedStore } from "../shared/plugin.ts"
import { client, itemsAtom } from "./client.ts"
import { Leftovers } from "./Leftovers.tsx"
import { WithStore } from "./look.tsx"
import { StoreForm } from "./StoreForm.tsx"

const EMPTY: OwnStore = {
  ...{ name: "", one: "", icon: "database", title: "title" },
  fields: [{ name: "title", label: "Title", required: true, type: { kind: "text" } }],
}
const NONE: ReadonlyArray<Item> = []

export const NewStorePage = () => {
  const t = useT(StoresMessages)
  const draft = useDraft(EMPTY, null)
  const save = useRun(client.mutation("SaveStore"))
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("stores"), href: "/stores" }]}
          leading={
            <KindIcon
              icon={actionIconOf(draft.value.icon)}
              tint="violet"
              size={36}
              label={t("store")}
            />
          }
          title={draft.value.name || t("newStore")}
          documentTitle={t("newStore")}
          description={t("noStoreHint")}
        />
      }
    >
      <StoreForm
        isNew
        draft={draft}
        pending={save.pending}
        onSave={async () => {
          const done = await save.run({
            payload: { id: null, was: null, store: draft.value },
            reactivityKeys: REACTIVITY,
          })
          if (done !== null) navigate(storeHref(done.value))
        }}
      />
    </Page>
  )
}

/** What a store is, and what its items hold that it has no field for. */
export const StoreSettingsPage = ({ params }: PageProps) => (
  <WithStore id={params.store}>{(store) => <Shown key={store.id} store={store} />}</WithStore>
)

const Shown = ({ store }: { readonly store: ListedStore }) => {
  const t = useT(StoresMessages)
  const { id, file, version, count, toRepair: _, ...own } = store
  const draft = useDraft<OwnStore, string>(own, version)
  const save = useRun(client.mutation("SaveStore"))
  const remove = useRun(client.mutation("RemoveStore"))
  const { value: items = NONE } = useLoadable(itemsAtom(id))
  const { value: schemas = {} } = useLoadable(schemasAtom)
  const { fields } = draft.value
  const check = draft.dirty ? checkerOf(fields, schemas) : null
  const unfit = check === null ? 0 : items.filter(({ values }) => isToRepair(check(values))).length
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[
            { label: t("stores"), href: "/stores" },
            { label: own.name, href: storeHref(id) },
          ]}
          leading={
            <KindIcon
              icon={actionIconOf(draft.value.icon)}
              tint="violet"
              size={36}
              label={t("store")}
            />
          }
          title={t("settings")}
          documentTitle={`${own.name}, ${t("settings")}`}
          description={t("whatItIsHint")}
          actions={
            <RemoveButton
              label={t("removeStore")}
              title={t("removeTitle", { name: own.name })}
              body={t("removeStoreBody", { count })}
              confirmLabel={t("remove")}
              onRemove={async () => {
                const done = await remove.run({
                  payload: { id, items: count },
                  reactivityKeys: REACTIVITY,
                })
                if (done !== null) navigate("/stores")
              }}
            />
          }
        />
      }
    >
      <div className="flex flex-col gap-8">
        <Leftovers store={store} items={items} />
        <StoreForm
          file={file}
          draft={draft}
          pending={save.pending}
          notice={
            unfit === 0 ? null : <Banner tone="warning">{t("willNotFit", { count: unfit })}</Banner>
          }
          onSave={async () => {
            const written = draft.value
            const done = await save.run({
              payload: { id, was: draft.on, store: written },
              reactivityKeys: REACTIVITY,
            })
            if (done !== null) draft.settle(written)
          }}
        />
      </div>
    </Page>
  )
}
