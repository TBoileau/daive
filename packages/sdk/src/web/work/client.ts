import { Atom } from "effect/reactivity"
import { type ItemRef, type RunnableRef, WORK, WORKERS, workRpcs } from "../../work/index.ts"
import { pluginClient } from "../client.ts"

/** What any page asks the core about the work it shows. */
export const work = pluginClient({ id: WORK, rpcs: workRpcs })

export const storesAtom = work.query("ListStores", undefined)
export const viewsAtom = work.query("ListViews", undefined)
export const workspacesAtom = work.query("ListWorkspaces", undefined)
export const runnablesAtom = work.query("ListRunnables", undefined)
export const abilitiesAtom = work.query("ListAbilities", undefined)
export const schemasAtom = work.query("ListSchemas", undefined)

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
export const launchAtom = work.mutation("Launch")

/** What changed is asked again by every page that shows it. */
export const REACTIVITY = [WORK]
