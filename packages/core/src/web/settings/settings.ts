import type { ValuesOf } from "@daive/sdk/plugin"
import { AsyncResult, Atom } from "effect/reactivity"
import { core } from "../../shared/core.ts"
import { coreClient } from "../client.ts"

/** The settings of the core or of a plugin, by its id. */
export const settingsAtom = Atom.family((plugin: string) =>
  coreClient.query("ReadSettings", { plugin }),
)

export const saveSettingsAtom = coreClient.mutation("SaveSettings")
export const saveSecretAtom = coreClient.mutation("SaveSecret")

export type CoreValues = ValuesOf<typeof core.settings>

/** What I chose for Daive itself; `null` until it is read. */
export const coreValuesAtom = Atom.make((get) =>
  AsyncResult.getOrElse(
    // What the server gives for the core is made from `core.settings`.
    AsyncResult.map(get(settingsAtom(core.id)), ({ values }) => values as CoreValues),
    () => null,
  ),
)
