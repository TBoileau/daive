import { WORK, workRpcs } from "../../work/index.ts"
import { pluginClient } from "../client.ts"

/** What any page asks the core about the work it shows. */
export const work = pluginClient({ id: WORK, rpcs: workRpcs })

export const storesAtom = work.query("ListStores", undefined)
export const viewsAtom = work.query("ListViews", undefined)
export const workspacesAtom = work.query("ListWorkspaces", undefined)
export const runnablesAtom = work.query("ListRunnables", undefined)
export const schemasAtom = work.query("ListSchemas", undefined)
export const saveViewAtom = work.mutation("SaveView")
export const removeViewAtom = work.mutation("RemoveView")
export const planLaunchAtom = work.mutation("PlanLaunch")
export const launchAtom = work.mutation("Launch")

/** What changed is asked again by every page that shows it. */
export const REACTIVITY = [WORK]
