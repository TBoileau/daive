import { pluginClient, storesAtom, viewsAtom } from "@daive/sdk/web"
import { WORK } from "@daive/sdk/work"
import { AsyncResult, Atom } from "effect/reactivity"
import { work } from "../../shared/work.ts"

export const client = pluginClient(work)

export const worktreesAtom = Atom.family((id: string) => client.query("ListWorktrees", { id }))

/** How many items a view of a store holds. */
const countAtom = Atom.family((asked: string) => {
  const { store, conditions } = JSON.parse(asked)
  return client.query(
    "ListItems",
    { store, conditions, most: 0 },
    { reactivityKeys: [WORK, store.slice(0, store.indexOf("."))] },
  )
})

/** The views I made, whose stores are there, and how many items each holds. */
export const shownViewsAtom = Atom.make((get) => {
  const stores = AsyncResult.getOrElse(get(storesAtom), () => [])
  const views = AsyncResult.getOrElse(get(viewsAtom), () => [])
  return views.flatMap((view) => {
    const store = stores.find(({ id }) => id === view.store)
    if (view.builtIn || store === undefined) return []
    const { conditions } = view
    return [{ view, store, count: countAtom(JSON.stringify({ store: store.id, conditions })) }]
  })
})
