import { pluginClient } from "@daive/sdk/web"
import { issues } from "../shared/plugin.ts"

export const client = pluginClient(issues)

export const issuesAtom = client.query("ListIssues", undefined)
export const targetsAtom = client.query("ListTargets", undefined)

export const issueHref = (id: string) => `/issues/${encodeURIComponent(id)}`
