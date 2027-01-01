import { literal } from "@daive/sdk/i18n"
import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { actionIconOf } from "@daive/ui"
import { AsyncResult, Atom } from "effect/reactivity"
import { Database } from "lucide-react"
import { StoresMessages } from "../shared/messages.ts"
import { stores } from "../shared/plugin.ts"
import { ownStoresAtom } from "./client.ts"
import { ItemPage } from "./ItemPage.tsx"
import { ItemsPage } from "./ItemsPage.tsx"
import { NewStorePage, StoreSettingsPage } from "./StoreSettingsPage.tsx"
import { StoresPage } from "./StoresPage.tsx"

const title = StoresMessages.text("stores")

export default defineWebPlugin(stores, {
  catalogs: [StoresMessages],
  pages: [
    { path: "/", component: StoresPage, title },
    { path: "/+new", component: NewStorePage, title },
    { path: "/:store", component: ItemsPage, title },
    { path: "/:store/settings", component: StoreSettingsPage, title },
    { path: "/:store/:item", component: ItemPage, title },
  ],
  navigation: [
    {
      ...{ label: title, icon: Database, category: "knowledge", order: 90 },
      badge: countBadge(ownStoresAtom, (all) => all.stores.length),
    },
  ],
  navigationSections: [
    {
      id: "mine",
      label: StoresMessages.text("myStores"),
      after: "knowledge",
      entries: Atom.make((get) =>
        AsyncResult.match(get(ownStoresAtom), {
          onInitial: () => [],
          onFailure: () => [],
          onSuccess: ({ value }) =>
            value.stores.map(({ id, name, icon }) => ({
              label: literal(name),
              icon: actionIconOf(icon),
              path: `/${encodeURIComponent(id)}`,
              badge: countBadge(
                ownStoresAtom,
                (all) => all.stores.find((one) => one.id === id)?.count ?? 0,
              ),
            })),
        }),
      ),
    },
  ],
})
