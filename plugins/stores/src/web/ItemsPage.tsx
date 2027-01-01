import type { PageProps } from "@daive/sdk/contracts/ui"
import { useFilters, useLoadable, useStoreViews } from "@daive/sdk/web"
import {
  AsyncContent,
  actionIconOf,
  Banner,
  Button,
  EmptyState,
  IconButton,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
  SearchField,
  ViewBar,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Plus, SearchX, Settings2 } from "lucide-react"
import { useMemo, useState } from "react"
import {
  type Item,
  isFound,
  isToRepair,
  itemHref,
  storeHref,
  titleFieldOf,
} from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import type { ListedStore } from "../shared/plugin.ts"
import { FITS, storeOf } from "../shared/store.ts"
import { itemsAtom } from "./client.ts"
import { glanceOf, ToRepairBadge, WithStore } from "./look.tsx"
import { NewItemDialog } from "./NewItemDialog.tsx"

/** How many rows are drawn at once: a page of thousands takes seconds to show. */
const ROWS = 200
const NONE: ReadonlyArray<Item> = []
const UNFIT = JSON.stringify([{ field: FITS, operator: "is", values: ["false"] }])
const searchIn = (query: URLSearchParams) => ({ search: query.get("search") ?? "" })

export const ItemsPage = ({ params }: PageProps) => (
  <WithStore id={params.store}>{(store) => <Shown key={store.id} store={store} />}</WithStore>
)

const Shown = ({ store }: { readonly store: ListedStore }) => {
  const t = useT(StoresMessages)
  const { id, name, icon } = store
  const { state, value: items = NONE, retry } = useLoadable(itemsAtom(id))
  const [{ search }, change] = useFilters(searchIn)
  const [adding, setAdding] = useState(false)
  const known = useMemo(() => storeOf(id, store), [id, store])
  const { shown: viewed, bar } = useStoreViews(known, items)
  const shown = viewed.filter((item) => isFound(item, search))
  const [most, setMost] = useState(ROWS)
  const unfit = items.filter(isToRepair).length
  const title = titleFieldOf(store)?.name
  const add = (
    <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
      {t("newItem")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={name}
          documentTitle={name}
          actions={
            <>
              <IconButton
                icon={Settings2}
                label={t("settings")}
                href={`${storeHref(id)}/settings`}
              />
              {add}
            </>
          }
          toolbar={
            <SearchField
              pageSearch
              className="w-64!"
              value={search}
              onChange={(words) => change({ search: words })}
              placeholder={t("searchPlaceholder")}
            />
          }
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("itemsUnreadable")}
        onRetry={retry}
        isEmpty={(all) => all.length === 0}
        empty={
          <EmptyState
            icon={actionIconOf(icon)}
            title={t("noItem")}
            description={t("noItemHint")}
            primary={add}
          />
        }
      >
        {() => (
          <div className="flex flex-col gap-4">
            {unfit === 0 ? null : (
              <Banner
                tone="warning"
                actions={
                  <Button size="sm" href={`?filters=${encodeURIComponent(UNFIT)}`}>
                    {t("showThem")}
                  </Button>
                }
              >
                {t("someToRepair", { count: unfit })}
              </Banner>
            )}
            <ViewBar {...bar} />
            {shown.length === 0 ? (
              <EmptyState
                size="section"
                icon={SearchX}
                title={t("noMatch")}
                description={t("noMatchHint")}
              />
            ) : (
              <List
                aria-label={name}
                items={shown.slice(0, most)}
                getKey={(item) => item.id}
                renderRow={(item) => {
                  const glance = glanceOf(store, title, item.values)
                  return (
                    <Row
                      href={itemHref(id, item.id)}
                      title={item.title}
                      badges={isToRepair(item) ? <ToRepairBadge /> : null}
                      meta={glance.length === 0 ? undefined : glance}
                      trailing={<RelativeTime at={item.updatedAt} />}
                    />
                  )
                }}
              />
            )}
            {shown.length <= most ? null : (
              <div>
                <Button onClick={() => setMost(most + ROWS)}>{t("showMore")}</Button>
              </div>
            )}
          </div>
        )}
      </AsyncContent>
      {adding ? <NewItemDialog store={store} onClose={() => setAdding(false)} /> : null}
    </Page>
  )
}
