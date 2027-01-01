import { itemsAtom, pluginClient, storesAtom, viewsAtom } from "@daive/sdk/web"
import { AsyncResult, Atom } from "effect/reactivity"
import { work } from "../../shared/work.ts"

export const client = pluginClient(work)

export const worktreesAtom = Atom.family((id: string) => client.query("ListWorktrees", { id }))

/** The views I made, whose stores are there, and how many items each holds. */
export const shownViewsAtom = Atom.make((get) => {
  const stores = AsyncResult.getOrElse(get(storesAtom), () => [])
  const views = AsyncResult.getOrElse(get(viewsAtom), () => [])
  return views.flatMap((view) => {
    const store = stores.find(({ id }) => id === view.store)
    if (view.builtIn || store === undefined) return []
    return [{ view, store, count: itemsAtom({ store: store.id, view: view.id, most: 0 }) }]
  })
})
