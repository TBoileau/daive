import type { Failure } from "@daive/sdk/plugin"
import { Effect } from "effect"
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
  /** Whether the orchestrator answers it first: I am asked when it does not. */
  readonly takes: (session: KeptSession, request: SessionRequest) => Effect.Effect<boolean>
  readonly isPaused: (session: KeptSession) => Effect.Effect<boolean>
  readonly hear: (said: SessionSaid) => Effect.Effect<void>
  /** Keeps for an orchestrator what is said to it, or what a run it started gave. */
  readonly tell: (space: string, told: Told) => Effect.Effect<void, Failure>
  /** What a turn cost, in dollars: it says how the limit is shared between all that used it. */
  readonly spent: (space: string | null, cost: number) => Effect.Effect<void>
}

export const SPACE_TOOLS = "daive.space."

/** Without spaces: what sessions are tested with. */
export const NO_SPACE: SpaceSide = {
  instructions: () => Effect.succeed(""),
  offers: [],
  find: () => undefined,
  lets: () => Effect.succeed(false),
  letAlways: () => Effect.void,
  takes: () => Effect.succeed(false),
  isPaused: () => Effect.succeed(false),
  hear: () => Effect.void,
  tell: () => Effect.void,
  spent: () => Effect.void,
}
