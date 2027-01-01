import type { Options } from "@anthropic-ai/claude-agent-sdk"

/**
 * What keeps the person's own settings, hooks, servers and sessions out of what Daive starts: they
 * would allow what was never allowed here.
 */
export const isolated = () => {
  // The marks of the Claude Code session Daive may itself run in.
  const { CLAUDECODE: _, CLAUDE_CODE_ENTRYPOINT: __, ...env } = process.env
  return {
    env: { ...env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" },
    settingSources: [],
    strictMcpConfig: true,
    persistSession: false,
  } satisfies Options
}
