import { useRun } from "@daive/sdk/web"
import type { InlineStatusState } from "@daive/ui"
import { Redacted } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"
import type {
  ClaudeSettingsChange,
  ClaudeSettingsDocument,
} from "../../../shared/claudeSettings.ts"
import { coreClient } from "../../client.ts"

/** Read again while it is shown: the terminal and an editor change it too. */
export const claudeSettingsAtom = coreClient
  .query("ReadClaudeSettings", undefined)
  .pipe(Atom.withRefresh("3 seconds"))

const saveClaudeSettingsAtom = coreClient.mutation("SaveClaudeSettings")

/** The file as the sections read it; a missing one is an empty document. */
export interface Saved {
  readonly document: ClaudeSettingsDocument
  /** The variables of `env` whose values stay on the server. */
  readonly hidden: ReadonlyArray<string>
}

/** Saves a change and says whether it was; a toast says why it was not. */
export const useClaudeSave = () => {
  const { run } = useRun(saveClaudeSettingsAtom)
  return async (
    change: ClaudeSettingsChange,
    /** The document the change was made on: what changed there since is never overwritten. */
    on: ClaudeSettingsDocument,
    secrets: Readonly<Record<string, string | null>> = {},
  ): Promise<boolean> => {
    const given = Object.entries(secrets).map(
      ([name, value]) => [name, value === null ? null : Redacted.make(value)] as const,
    )
    return (await run({ payload: { on, change, secrets: Object.fromEntries(given) } })) !== null
  }
}

/** A patch saved at once, its row saying what became of it. */
export const useImmediatePatch = (saved: Saved) => {
  const save = useClaudeSave()
  const [state, setState] = useState<InlineStatusState>("idle")
  const send = async (patch: ClaudeSettingsDocument, on = saved.document): Promise<boolean> => {
    setState("saving")
    const done = await save({ _tag: "Patch", patch }, on)
    setState(done ? "saved" : "idle")
    return done
  }
  return { state, send }
}
