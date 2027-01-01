import { EMPTY_HEAD, RunnableFile, RunnableHead } from "@daive/sdk/work"
import { Schema } from "effect"

/** What an agent says besides what everything that runs does. */
export const AgentHead = Schema.Struct({
  /** `opus`; the one of the settings without it. */
  model: Schema.NullOr(Schema.String),
  /** Tools of Claude Code beyond those that read: `Bash`. */
  tools: Schema.Array(Schema.String),
})
export type AgentHead = typeof AgentHead.Type

/** An agent as it is written: `source` is its instructions. */
export const Agent = Schema.Struct({
  ...RunnableHead.fields,
  ...AgentHead.fields,
  source: Schema.NonEmptyString,
})
export type Agent = typeof Agent.Type

export const AgentFile = Schema.Struct({ ...RunnableFile.fields, ...AgentHead.fields })
export type AgentFile = typeof AgentFile.Type

export const INITIAL: AgentHead = { model: null, tools: [] }
export const NEW_AGENT: Agent = { ...EMPTY_HEAD, ...INITIAL, source: "" }

/** The kind the agents are, for what starts them. */
export const AGENT = "agent"
export const AGENTS_HREF = "/agents"
export const NEW_HREF = `${AGENTS_HREF}/+new`
export const agentHref = (id: string) => `${AGENTS_HREF}/${encodeURIComponent(id)}`
