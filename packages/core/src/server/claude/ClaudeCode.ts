import type { Failure } from "@daive/sdk/plugin"
import type { Document } from "@daive/sdk/server"
import { Context, type Effect, type JsonSchema } from "effect"
import type { Happening } from "../../shared/automations.ts"
import type { Permission } from "../../shared/permission.ts"
import type { QuotaWindow } from "../../shared/quotas.ts"
import type { ToolRules } from "../../shared/toolRules.ts"

/** What an agent is asked to do, and what it may do it with. */
export interface AgentJob {
  readonly projectFolder: string
  readonly instructions: string
  /** What it starts on; `null` when a person started it. */
  readonly event: Happening | null
  readonly model: string | null
  /** Tools of Claude Code it may use, beyond reading the project. */
  readonly tools: ReadonlyArray<string>
  /** What the person allows of these tools, asks for, or never allows, as they change it. */
  readonly rules: Pick<Document<ToolRules>, "get" | "changes">
  /** Whether it may read out of the project. */
  readonly readOutside: Effect.Effect<Permission>
  /** Its auto mode is on from the start. */
  readonly auto: boolean
  readonly turns: number
  readonly actions: ReadonlyArray<{
    readonly id: string
    readonly help: string
    readonly input: JsonSchema.JsonSchema
  }>
  /** `judged`: the auto mode of Claude Code found it safe. */
  readonly act: (
    action: string,
    input: unknown,
    judged?: boolean,
  ) => Effect.Effect<unknown, Failure>
  /** Whether a tool of Claude Code may be used: asks the person, unless they always allow it. */
  readonly allow: (
    tool: string,
    input: unknown,
    call: {
      /** What “always” would stand for: `Bash(git status:*)`. */
      readonly rules: ReadonlyArray<string>
      /** Its auto mode should have judged it, and could not. */
      readonly unchecked: boolean
    },
  ) => Effect.Effect<boolean>
  /** A tool was used, or refused, without a question. */
  readonly noted: (
    tool: string,
    input: unknown,
    end: { readonly outcome: "done" | "failed" | "refused" | "cut"; readonly why: string | null },
  ) => Effect.Effect<void>
  /** Gives, once it runs, how its auto mode is turned on. */
  readonly started: (auto: Effect.Effect<void, Failure>) => Effect.Effect<void>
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
