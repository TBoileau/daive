import { homedir } from "node:os"
import { query } from "@anthropic-ai/claude-agent-sdk"
import { Failure } from "@daive/sdk/plugin"
import { Effect, Layer } from "effect"
import { ClaudeCode } from "./ClaudeCode.ts"
import { quotasOf } from "./quotasOf.ts"

/** A prompt that never comes: Claude Code starts, answers what it is asked, and sends nothing. */
const silence: AsyncIterable<never> = {
  [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => {}) }),
}

/** What Claude Code runs with: not the marks of the Claude Code session Daive may run in. */
const childEnv = () => {
  const { CLAUDECODE: _, CLAUDE_CODE_ENTRYPOINT: __, ...env } = process.env
  return env
}

/** Claude Code, through its Agent SDK. */
export const AgentSdk = Layer.succeed(
  ClaudeCode,
  ClaudeCode.of({
    quotas: Effect.acquireUseRelease(
      Effect.try({
        try: () =>
          query({
            prompt: silence,
            // None of the person's settings, hooks or servers: only the account is asked.
            options: {
              cwd: homedir(),
              env: { ...childEnv(), ENABLE_CLAUDEAI_MCP_SERVERS: "false" },
              settingSources: [],
              strictMcpConfig: true,
              tools: [],
              persistSession: false,
            },
          }),
        catch: Failure.from,
      }),
      (claude) =>
        Effect.tryPromise({
          // Its name says it may change; the types then say so here.
          try: () =>
            claude.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({
              skipBehaviors: true,
            }),
          catch: Failure.from,
        }),
      (claude) => Effect.sync(() => claude.close()),
    ).pipe(
      Effect.map(quotasOf),
      Effect.timeoutOrElse({
        duration: "30 seconds",
        orElse: () => Effect.fail(Failure.of("Claude Code did not answer within 30 seconds.")),
      }),
    ),
  }),
)
