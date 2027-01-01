import type { WorkItem } from "@daive/sdk/server"
import type { Workspace } from "@daive/sdk/work"
import { Context } from "effect"
import type { Starter } from "../../shared/automations.ts"

/** Where something works: what it starts works there too. */
export interface Station {
  readonly workspace: Workspace | null
  readonly folder: string
  readonly branch: string | null
}

/** Who makes an action, for one that starts something: a run, or a session. */
export interface CallerOf extends Station {
  readonly by: Starter
  readonly item: WorkItem | null
  /** How many runs are above it. */
  readonly depth: number
}

/** `null` when no run and no session makes it. */
export const Caller = Context.Reference<CallerOf | null>("@daive/core/Caller", {
  defaultValue: () => null,
})
