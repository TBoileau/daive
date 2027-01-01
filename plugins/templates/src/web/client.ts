import { pluginClient } from "@daive/sdk/web"
import { Atom } from "effect/reactivity"
import { templates } from "../shared/plugin.ts"

export const client = pluginClient(templates)

export const templatesAtom = client.query("ListTemplates", undefined)
export const pagesAtom = client.query("ListPages", undefined)
export const shownAtom = Atom.family((id: string) => client.query("ReadPage", { id }))

// Neither changes with what is saved.
const ALONE = { reactivityKeys: [] }
export const drawnAtom = Atom.family((source: string) =>
  client.query("DrawView", { source }, ALONE),
)
export const reactTypesAtom = client.query("ReadReactTypes", undefined, ALONE)
