import { FileProblems, useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  actionIconOf,
  Button,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Database, Plus } from "lucide-react"
import { NEW_STORE, storeHref } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import { ownStoresAtom } from "./client.ts"
import { ToRepairBadge } from "./look.tsx"

/** The stores I made. */
export const StoresPage = () => {
  const t = useT(StoresMessages)
  const { state, retry } = useLoadable(ownStoresAtom)
  const add = (
    <Button variant="primary" icon={Plus} href={NEW_STORE}>
      {t("newStore")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("stores")}
          documentTitle={t("stores")}
          description={t("storesHint")}
          actions={add}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("unreadable")}
        onRetry={retry}
        isEmpty={({ stores, problems }) => stores.length + problems.length === 0}
        empty={
          <EmptyState
            icon={Database}
            title={t("noStore")}
            description={t("noStoreHint")}
            primary={add}
          />
        }
      >
        {({ stores, problems }) => (
          <div className="flex flex-col gap-4">
            <FileProblems problems={problems} />
            <List
              aria-label={t("stores")}
              items={stores}
              getKey={({ id }) => id}
              renderRow={({ id, name, icon, fields, count, toRepair }) => {
                const Icon = actionIconOf(icon)
                return (
                  <Row
                    href={storeHref(id)}
                    leading={<Icon aria-hidden className="size-4 text-tertiary" />}
                    title={name}
                    badges={toRepair === 0 ? null : <ToRepairBadge count={toRepair} />}
                    meta={[
                      t("countItems", { count }),
                      fields
                        .slice(0, 6)
                        .map((field) => field.label ?? field.name)
                        .join(", "),
                    ]}
                  />
                )
              }}
            />
          </div>
        )}
      </AsyncContent>
    </Page>
  )
}
