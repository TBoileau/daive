import type { Text } from "@daive/sdk/i18n"
import type { Failure } from "@daive/sdk/plugin"
import type { JsonSchema } from "@daive/sdk/schema"
import type { Document, WorkItem } from "@daive/sdk/server"
import { Context, type Effect, type Scope } from "effect"
import type { Happening } from "../../shared/automations.ts"
import type { Permission } from "../../shared/permission.ts"
import type { QuotaWindow } from "../../shared/quotas.ts"
import type {
  SessionAnswer,
  SessionCommand,
  SessionImage,
  SessionMode,
  SessionRequest,
  ThreadEntry,
  Told,
} from "../../shared/sessions.ts"
import type { ToolRules } from "../../shared/toolRules.ts"
import type { ToolOffer } from "./actionServer.ts"

/** What an agent is asked to do, and what it may do it with. */
export interface AgentJob {
  /** Where it works. */
  readonly folder: string
  readonly instructions: string
  /** What it is told first: why it runs, and on what. */
  readonly prompt: string
  readonly event: Happening | null
  readonly item: WorkItem | null
  /** What it must give at its end, if anything. */
  readonly outputs: JsonSchema | null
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
  readonly actions: ReadonlyArray<ToolOffer>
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
  /** What it cost, in dollars. */
  readonly spent: (cost: number) => Effect.Effect<void>
}

/** What a session asks the person. */
export type TalkRequest =
  | {
      readonly type: "tool"
      readonly tool: string
      readonly input: unknown
      /** What “always” would stand for. */
      readonly rules: ReadonlyArray<string>
    }
  | {
      readonly type: "question"
      readonly questions: Extract<SessionRequest, { readonly kind: "question" }>["questions"]
    }
  | { readonly type: "plan"; readonly plan: string }

/** What is heard of a session. */
export type Heard =
  | { readonly type: "entry"; readonly entry: ThreadEntry }
  | { readonly type: "mode"; readonly mode: SessionMode }
  /** It did what it was asked, or could not: it waits for what comes next. */
  | {
      readonly type: "ended"
      readonly problem: string | null
      /** In dollars, as its account would be billed by use. */
      readonly cost: number
    }
  /** How many things it left in the background. */
  | { readonly type: "background"; readonly count: number }
  /** Its process is over. */
  | { readonly type: "gone"; readonly problem: Text | null }

/** A conversation to start, or to take up again. */
export interface TalkJob {
  /** The id of the session, for Claude Code too. */
  readonly id: string
  /** Something was said in it already. */
  readonly begun: boolean
  readonly folder: string
  /** Told besides what Claude Code always is. */
  readonly instructions: string
  readonly model: string | null
  readonly mode: SessionMode
  /** The only tools of Claude Code it has; all of them without it. */
  readonly tools?: ReadonlyArray<string> | undefined
  /** With what the person set up for Claude Code. */
  readonly mine: boolean
  /** The folder whose own set up is followed too, hooks included; `null` when it is not trusted. */
  readonly trusted: string | null
  readonly actions: Effect.Effect<ReadonlyArray<ToolOffer>>
  /** `judged`: the auto mode of Claude Code found it safe. */
  readonly act: (action: string, input: unknown, judged: boolean) => Effect.Effect<unknown, Failure>
  readonly rules: Pick<Document<ToolRules>, "get" | "changes">
  readonly readOutside: Effect.Effect<Permission>
  readonly ask: (request: TalkRequest) => Effect.Effect<SessionAnswer>
  readonly heard: (heard: Heard) => Effect.Effect<void>
}

/** What is said to it. */
export interface Words {
  /** A UUID: its entry has the same. */
  readonly id: string
  readonly text: string
  readonly images: ReadonlyArray<SessionImage>
  /** The page the person looks at. */
  readonly page: { readonly href: string; readonly title: string } | null
  /** All there is to know of what the session is about, with the first words. */
  readonly item: string | null
  /** What was said without the person since their last words, and not heard yet. */
  readonly told?: ReadonlyArray<Told>
}

/** A conversation under way. */
export interface Talk {
  readonly say: (words: Words) => Effect.Effect<void>
  /** Stops its turn. Gives those of `queued`, by their id, that it will not read either. */
  readonly interrupt: (
    queued: ReadonlyArray<string>,
  ) => Effect.Effect<ReadonlyArray<string>, Failure>
  readonly setModel: (model: string | null) => Effect.Effect<void, Failure>
  readonly setMode: (mode: SessionMode) => Effect.Effect<void, Failure>
  readonly commands: Effect.Effect<ReadonlyArray<SessionCommand>, Failure>
}

/** Claude Code on this computer, with the account of the person. */
export class ClaudeCode extends Context.Service<
  ClaudeCode,
  {
    /** How much of each limit of the plan is used. Each read starts a process, and sends nothing. */
    readonly quotas: Effect.Effect<ReadonlyArray<QuotaWindow>, Failure>
    /** Runs an agent to its end, and gives its outputs. Its process stops with the effect. */
    readonly run: (job: AgentJob) => Effect.Effect<unknown, Failure>
    /** Its process stops with the scope; what was said can be taken up again. */
    readonly converse: (job: TalkJob) => Effect.Effect<Talk, Failure, Scope.Scope>
    /** What was said in a session, `actions` being the names of those it may have used. */
    readonly history: (
      id: string,
      folder: string,
      actions: ReadonlyArray<string>,
    ) => Effect.Effect<ReadonlyArray<ThreadEntry>, Failure>
  }
>()("@daive/core/ClaudeCode") {}
