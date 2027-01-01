import { pluginClient } from "@daive/sdk/web"
import { RUNS } from "@daive/sdk/work"
import { Atom } from "effect/reactivity"
import { automations } from "../../shared/automations.ts"

export const client = pluginClient(automations)

export const hooksAtom = client.query("ListHooks", undefined)
export const runsAtom = client.query("ListRuns", undefined, { reactivityKeys: [RUNS] })
export const runAtom = Atom.family((id: string) =>
  client.query("ReadRun", { id }, { reactivityKeys: [RUNS] }),
)
/** One that is over does not change any more: it is read once. */
export const endedRunAtom = Atom.family((id: string) =>
  client.query("ReadRun", { id }, { reactivityKeys: [] }),
)
export const actionsAtom = client.query("ListActions", undefined)
export const toolRulesAtom = client.query("ListToolRules", undefined)
export const eventsAtom = client.query("ListEvents", undefined)
