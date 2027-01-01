import { useRun } from "@daive/sdk/web"
import { useAtomValue } from "@effect/atom-react"
import { core } from "../../shared/core.ts"
import { type CoreValues, coreValuesAtom, saveSettingsAtom } from "./settings.ts"

/** What I chose for Daive itself, and how to choose again. */
export const useCoreValues = () => {
  const { run } = useRun(saveSettingsAtom)
  return {
    values: useAtomValue(coreValuesAtom),
    /** Whether it was saved. */
    save: async (values: Partial<CoreValues>) =>
      (await run({ payload: { plugin: core.id, values } })) !== null,
  }
}
