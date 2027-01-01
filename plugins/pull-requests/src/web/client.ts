import { pluginClient } from "@daive/sdk/web"
import { pullRequests } from "../shared/plugin.ts"

export const client = pluginClient(pullRequests)

export const pullsAtom = client.query("ListPullRequests", undefined)
export const placesAtom = client.query("ListPlaces", undefined)

export const pullHref = (id: string) => `/pull-requests/${encodeURIComponent(id)}`
