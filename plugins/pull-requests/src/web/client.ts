import { pluginClient } from "@daive/sdk/web"
import { Atom } from "effect/reactivity"
import { pullRequests } from "../shared/plugin.ts"

export const client = pluginClient(pullRequests)

export const pullsAtom = client.query("ListPullRequests", undefined)
export const pullAtom = Atom.family((id: string) => client.query("ReadPullRequest", { id }))
export const logAtom = Atom.family((id: string) =>
  Atom.family((run: string) => client.query("ReadCheckLog", { id, run })),
)
export const placesAtom = client.query("ListPlaces", undefined)
