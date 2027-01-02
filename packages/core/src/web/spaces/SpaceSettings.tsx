import { navigate, RemoveButton, useDraft, useFilters, useLoadable, useRun } from "@daive/sdk/web"
import { Button, ConfirmDialog, Page, PageHeader, Tabs } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Archive, ArchiveRestore, LayoutDashboard, Pencil, ShieldCheck } from "lucide-react"
import { type ReactNode, useState } from "react"
import type { ComposedSpace, ListedSpace } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { client, deskAtom } from "./client.ts"
import { SpaceIcon } from "./look.tsx"
import { OrdersForm } from "./OrdersForm.tsx"
import { PagesEditor } from "./PagesEditor.tsx"
import { SpaceForm } from "./SpaceForm.tsx"

const composedOf = (space: ListedSpace): ComposedSpace => {
  const { name, icon, color, count, subjects, views, menu } = space
  return { name, icon, color, count, subjects, views, menu }
}

const tabIn = (query: URLSearchParams) => ({ tab: query.get("tab") ?? "" })

/** What a space is, its pages, and what its orchestrator may do. */
export const SpaceSettings = ({
  space,
  banner,
}: {
  readonly space: ListedSpace
  readonly banner: ReactNode
}) => {
  const t = useT(SpacesMessages)
  const { id, version, archived } = space
  const [address, change] = useFilters(tabIn)
  const tab = address.tab === "pages" || address.tab === "orders" ? address.tab : "space"
  const draft = useDraft<ComposedSpace, string>(composedOf(space), version)
  const save = useRun(client.mutation("SaveSpace"))
  const archive = useRun(client.mutation("ArchiveSpace"))
  const reopen = useRun(client.mutation("ReopenSpace"))
  const remove = useRun(client.mutation("RemoveSpace"))
  const { value: desk } = useLoadable(deskAtom(id))
  const [archiving, setArchiving] = useState(false)
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          title={t("settings")}
          documentTitle={`${t("settings")} · ${space.name}`}
          description={space.name}
          leading={<SpaceIcon space={space} />}
          toolbar={
            <Tabs
              aria-label={t("settings")}
              value={tab}
              onChange={(tab) => change({ tab: tab === "space" ? "" : tab })}
              items={[
                { value: "space", label: t("space"), icon: Pencil },
                {
                  ...{ value: "pages", label: t("pages"), icon: LayoutDashboard },
                  count: space.pages.length,
                },
                { value: "orders", label: t("orders"), icon: ShieldCheck },
              ]}
            />
          }
          actions={
            <>
              {archived ? (
                <Button
                  icon={ArchiveRestore}
                  pending={reopen.pending}
                  onClick={() => void reopen.run({ payload: { id } })}
                >
                  {t("reopen")}
                </Button>
              ) : (
                <Button icon={Archive} pending={archive.pending} onClick={() => setArchiving(true)}>
                  {t("archive")}
                </Button>
              )}
              <RemoveButton
                label={t("removeSpace")}
                title={t("removeTitle", { name: space.name })}
                body={t("removeBody")}
                confirmLabel={t("remove")}
                onRemove={async () => {
                  if ((await remove.run({ payload: { id } })) !== null) navigate("/spaces")
                }}
              />
            </>
          }
        />
      }
    >
      {banner}
      {/* Hidden, it keeps what its fields hold. */}
      <div hidden={tab !== "space"}>
        <SpaceForm
          id={id}
          pages={space.pages}
          draft={draft}
          pending={save.pending}
          onSave={async () => {
            const written = draft.value
            const done = await save.run({ payload: { id, was: draft.on, space: written } })
            if (done !== null) draft.settle(written)
          }}
        />
      </div>
      {tab === "pages" ? <PagesEditor space={space} isDraft={draft.dirty} /> : null}
      {desk === undefined ? null : (
        <div hidden={tab !== "orders"}>
          <OrdersForm id={id} orders={desk.orders} />
        </div>
      )}
      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title={t("archiveTitle", { name: space.name })}
        body={t("archiveBody")}
        confirmLabel={t("archive")}
        onConfirm={async () => {
          if ((await archive.run({ payload: { id } })) !== null) navigate("/spaces")
        }}
      />
    </Page>
  )
}
