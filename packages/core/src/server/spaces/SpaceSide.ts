import type { Failure } from "@daive/sdk/plugin"
import type { Effect, Schema } from "effect"
import type { KeptSession, SessionRequest, Told } from "../../shared/sessions.ts"
import type { Offered } from "../automations/AutomationHub.ts"
import type { ToolOffer } from "../claude/actionServer.ts"
import type { Use } from "../sessions/sessionTools.ts"

/** What happened to a session, for the spaces it is in. */
export type SessionSaid = { readonly session: KeptSession } & (
  | { readonly type: "asked"; readonly request: SessionRequest }
  /** It stopped working: `words` is the last thing it said. */
  | { readonly type: "ended"; readonly problem: string | null; readonly words: string }
)

/**
 * What the sessions know of the spaces. They are made before them, and ask each time: an
 * orchestrator is a session, and so is what it starts.
 */
export interface SpaceSide {
  /** What the orchestrator of a space is told of itself, besides what every session is. */
  readonly instructions: (space: string) => Effect.Effect<string>
  readonly offers: ReadonlyArray<ToolOffer>
  readonly find: (
    space: string,
    tool: string,
  ) => ((given: unknown) => Effect.Effect<Use, Failure>) | undefined
  /** Whether I let it do that by itself; `cited` is what it is done to: `@session/1f2e3d4c`. */
  readonly lets: (space: string, offered: Offered, cited: string | null) => Effect.Effect<boolean>
  /** From now on, in this space. */
  readonly letAlways: (space: string, offered: Offered) => Effect.Effect<void, Failure>
  /** Fails once the space stands still: what I allowed before is asked again after. */
  readonly goesOn: (space: string) => Effect.Effect<void, Failure>
  /** What an orchestrator was told that I am asked, until `tell` says what came of it. */
  readonly waits: (space: string, key: string, tool: string) => Effect.Effect<void>
  /** Whether the orchestrator answers it first: I am asked when it does not. */
  readonly takes: (session: KeptSession, request: SessionRequest) => Effect.Effect<boolean>
  readonly isPaused: (session: KeptSession) => Effect.Effect<boolean>
  readonly hear: (said: SessionSaid) => Effect.Effect<void>
  /** Keeps for an orchestrator what is said to it, or what a run it started gave. */
  readonly tell: (space: string, told: Told) => Effect.Effect<void, Failure>
  /** The same, of what it waited for under `key`. */
  readonly came: (space: string, key: string, came: Came) => Effect.Effect<void>
  /** What a turn cost, in dollars: it says how the limit is shared between all that used it. */
  readonly spent: (space: string | null, cost: number) => Effect.Effect<void>
}

/** What came of something I was asked to let an orchestrator do. */
export interface Came {
  readonly asked: string
  /** I said no: this is my word, and nothing else in it is. */
  readonly refused: boolean
  readonly data: Schema.Json
}

export const SPACE_TOOLS = "daive.space."
