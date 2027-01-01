import { pluginClient } from "@daive/sdk/web"
import { Atom } from "effect/reactivity"
import { stores } from "../shared/plugin.ts"

export const client = pluginClient(stores)

export const ownStoresAtom = client.query("ListStores", undefined)
export const itemsAtom = Atom.family((store: string) => client.query("ListItems", { store }))
