import { Atom } from "effect/reactivity"
import {
  type ItemRef,
  type RunnableRef,
  SPACES,
  WORK,
  WORKERS,
  workRpcs,
} from "../../work/index.ts"
import { pluginClient } from "../client.ts"

/** What any page asks the core about the work it shows. */
export const work = pluginClient({ id: WORK, rpcs: workRpcs })

export const storesAtom = work.query("ListStores", undefined)
/** Those of the spaces change with what is in them. */
export const viewsAtom = work.query("ListViews", undefined, { reactivityKeys: [WORK, SPACES] })
export const templatesAtom = work.query("ListTemplates", undefined)
export const workspacesAtom = work.query("ListWorkspaces", undefined)
export const runnablesAtom = work.query("ListRunnables", undefined)
export const abilitiesAtom = work.query("ListAbilities", undefined)
export const schemasAtom = work.query("ListSchemas", undefined)

/** Items of a store: atoms are told apart by a text. */
export interface ItemsAsked {
  readonly store: string
  /** All of them without. */
  readonly view: string | null
  readonly most: number
}
const itemsOf = Atom.family((asked: string) => {
  const { store, view, most } = JSON.parse(asked) as ItemsAsked
  const [plugin = ""] = store.split(".")
  const payload = { store, conditions: [], most, ...(view === null ? {} : { view }) }
  // They change with the plugin that has them.
  return work.query("ListItems", payload, { reactivityKeys: [WORK, plugin] })
})
export const itemsAtom = ({ store, view, most }: ItemsAsked) =>
  itemsOf(JSON.stringify({ store, view, most }))

/** What ran on an item, or of something that runs: atoms are told apart by a text. */
export interface WorkOf {
  readonly item: ItemRef | null
  readonly runnable: RunnableRef | null
}
const workOf = Atom.family((of: string) =>
  work.query("ListWork", JSON.parse(of) as WorkOf, { reactivityKeys: [WORK, ...WORKERS] }),
)
export const workOfAtom = ({ item, runnable }: WorkOf) =>
  workOf(
    JSON.stringify({
      item: item && { store: item.store, id: item.id },
      runnable: runnable && { kind: runnable.kind, id: runnable.id },
    }),
  )
export const saveViewAtom = work.mutation("SaveView")
export const removeViewAtom = work.mutation("RemoveView")
export const planLaunchAtom = work.mutation("PlanLaunch")
export const searchReferencesAtom = work.mutation("SearchReferences")
/** Those that `session/1f8e` finds: the one that has this id, when it is a whole one. */
export const namedAtom = Atom.family((asked: string) => {
  const cut = asked.indexOf("/")
  return work.query("SearchReferences", {
    prefix: asked.slice(0, cut),
    typed: asked.slice(cut + 1),
  })
})
export const placeOnHomeAtom = work.mutation("PlaceOnHome")
export const launchAtom = work.mutation("Launch")

/** What changed is asked again by every page that shows it. */
export const REACTIVITY = [WORK]
