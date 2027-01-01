import { pluginClient } from "@daive/sdk/web"
import { Atom } from "effect/reactivity"
import { issues } from "../shared/plugin.ts"

export const client = pluginClient(issues)

export const issuesAtom = client.query("ListIssues", undefined)
export const issueAtom = Atom.family((id: string) => client.query("ReadIssue", { id }))
export const linksAtom = Atom.family((id: string) => client.query("ReadLinks", { id }))
export const targetsAtom = client.query("ListTargets", undefined)
