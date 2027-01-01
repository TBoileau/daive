import { pluginClient } from "@daive/sdk/web"
import { Atom } from "effect/reactivity"
import { type AutomationKind, automations } from "../../shared/automations.ts"

export const client = pluginClient(automations)

export const automationsAtom = client.query("ListAutomations", undefined)
export const runsAtom = client.query("ListRuns", undefined)
export const runAtom = Atom.family((id: string) => client.query("ReadRun", { id }))
export const actionsAtom = client.query("ListActions", undefined)
export const toolRulesAtom = client.query("ListToolRules", undefined)
export const eventsAtom = client.query("ListEvents", undefined)

const FOLDERS = { agent: "agents", script: "scripts" } as const satisfies Record<
  AutomationKind,
  string
>

export const listHref = (kind: AutomationKind) => `/automations/${FOLDERS[kind]}`
export const automationHref = (kind: AutomationKind, name: string) =>
  `${listHref(kind)}/${encodeURIComponent(name)}`
