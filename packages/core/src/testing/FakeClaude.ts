import { Clock, Effect, Layer } from "effect"
import { ClaudeCode } from "../server/claude/ClaudeCode.ts"

const HOUR = 60 * 60 * 1000

/** A Claude Code that is not one: nothing is started, and nobody's account is read. */
export const FakeClaude = Layer.succeed(
  ClaudeCode,
  ClaudeCode.of({
    quotas: Effect.map(Clock.currentTimeMillis, (now) => [
      { kind: "session", model: null, used: 38, resetsAt: now + 2 * HOUR },
      { kind: "week", model: null, used: 62, resetsAt: now + 75 * HOUR },
    ]),
  }),
)
