import type { Failure } from "@daive/sdk/plugin"
import { Context, type Effect, type JsonSchema } from "effect"
import type { Happening } from "../../shared/automations.ts"
import type { QuotaWindow } from "../../shared/quotas.ts"

/** What an agent is asked to do, and what it may do it with. */
export interface AgentJob {
  readonly projectFolder: string
  readonly instructions: string
  /** What it starts on; `null` when a person started it. */
  readonly event: Happening | null
  readonly model: string | null
  /** Tools of Claude Code it may use, beyond reading the project. */
  readonly tools: ReadonlyArray<string>
  readonly actions: ReadonlyArray<{
    readonly id: string
    readonly help: string
    readonly input: JsonSchema.JsonSchema
  }>
  readonly act: (action: string, input: unknown) => Effect.Effect<unknown, Failure>
  /** Asks the person before a tool of Claude Code is used. */
  readonly allow: (tool: string, input: unknown) => Effect.Effect<boolean>
  readonly say: (text: string) => Effect.Effect<void>
}

/** Claude Code on this computer, with the account of the person. */
export class ClaudeCode extends Context.Service<
  ClaudeCode,
  {
    /** How much of each limit of the plan is used. Each read starts a process, and sends nothing. */
    readonly quotas: Effect.Effect<ReadonlyArray<QuotaWindow>, Failure>
    /** Runs an agent to its end. Its process stops with the effect. */
    readonly run: (job: AgentJob) => Effect.Effect<void, Failure>
  }
>()("@daive/core/ClaudeCode") {}
