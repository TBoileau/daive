import type { NavigationSection } from "@daive/sdk/contracts/ui"
import { countBadge } from "@daive/sdk/web"
import { actionIconOf } from "@daive/ui"
import { Atom } from "effect/reactivity"
import { WorkMessages } from "../../shared/workMessages.ts"
import { shownViewsAtom } from "./client.ts"

/** My views of any store, in the navigation. */
export const viewsSection: NavigationSection = {
  id: "views",
  label: WorkMessages.text("views"),
  after: "work",
  entries: Atom.make((get) =>
    get(shownViewsAtom).map(({ view, store, count }) => ({
      label: view.name,
      icon: actionIconOf(store.icon),
      path: `${store.href}?view=${encodeURIComponent(view.id)}`,
      badge: countBadge(count, ({ total }) => total),
    })),
  ),
}
