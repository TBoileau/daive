import type { Options } from "@anthropic-ai/claude-agent-sdk"

/** What Claude Code starts with, without the marks of the session Daive may itself run in. */
export const ownEnv = () => {
  const { CLAUDECODE: _, CLAUDE_CODE_ENTRYPOINT: __, ...env } = process.env
  return env
}

/**
 * What keeps the person's own settings, hooks, servers and sessions out of what Daive starts: they
 * would allow what was never allowed here.
 */
export const isolated = () =>
  ({
    env: { ...ownEnv(), ENABLE_CLAUDEAI_MCP_SERVERS: "false" },
    settingSources: [],
    strictMcpConfig: true,
    persistSession: false,
  }) satisfies Options
