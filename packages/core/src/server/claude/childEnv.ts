/** What Claude Code runs with: not the marks of the Claude Code session Daive may run in. */
export const childEnv = () => {
  const { CLAUDECODE: _, CLAUDE_CODE_ENTRYPOINT: __, ...env } = process.env
  return env
}
