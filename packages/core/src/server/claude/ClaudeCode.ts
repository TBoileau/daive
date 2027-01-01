import type { Failure } from "@daive/sdk/plugin"
import { Context, type Effect } from "effect"
import type { QuotaWindow } from "../../shared/quotas.ts"

/** Claude Code on this computer, with the account of the person. */
export class ClaudeCode extends Context.Service<
  ClaudeCode,
  {
    /** How much of each limit of the plan is used. Each read starts a process, and sends nothing. */
    readonly quotas: Effect.Effect<ReadonlyArray<QuotaWindow>, Failure>
  }
>()("@daive/core/ClaudeCode") {}
