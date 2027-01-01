import type { Failure } from "@daive/sdk/plugin"
import type { JsonSchema } from "@daive/sdk/schema"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js"
import { Effect } from "effect"

export const SERVER = "daive"

/** An action, as Claude is offered it. */
export interface ToolOffer {
  readonly id: string
  readonly help: string
  readonly input: JsonSchema
  /** Claude knows its input from the start, without looking for it first. */
  readonly always?: boolean
}

/** A dot is not allowed in the name of a tool: `issues.comment` is `issues_comment`. */
const toolOf = (action: string) => action.replaceAll(".", "_")

/** How Claude Code names an action among its tools. */
export const nameOfAction = (id: string) => `mcp__${SERVER}__${toolOf(id)}`

export const isAction = (tool: string) => tool.startsWith(`mcp__${SERVER}__`)

/** The actions of the plugins, as the tools of a server Claude Code is given. */
export const serverOf = (
  {
    actions,
    act,
  }: {
    readonly actions: Effect.Effect<ReadonlyArray<ToolOffer>>
    readonly act: (id: string, input: unknown, judged: boolean) => Effect.Effect<unknown, Failure>
  },
  /** Whether the auto mode let this call through by itself. */
  judged: (call: unknown) => boolean,
  run: <A>(effect: Effect.Effect<A>, signal: AbortSignal) => Promise<A>,
) => {
  const server = new McpServer({ name: SERVER, version: "1.0.0" }, { capabilities: { tools: {} } })
  server.server.setRequestHandler(ListToolsRequestSchema, async (_, { signal }) => ({
    tools: (await run(actions, signal)).map(({ id, help, input, always = false }) => ({
      name: toolOf(id),
      description: help,
      inputSchema: { ...input, type: "object" as const },
      ...(always ? { _meta: { "anthropic/alwaysLoad": true } } : {}),
    })),
  }))
  server.server.setRequestHandler(CallToolRequestSchema, async ({ params }, { signal }) => {
    const action = (await run(actions, signal)).find(({ id }) => toolOf(id) === params.name)
    const text = (words: string, isError = false) => ({
      content: [{ type: "text" as const, text: words }],
      isError,
    })
    if (action === undefined) return text(`There is no tool "${params.name}".`, true)
    return run(
      act(action.id, params.arguments ?? {}, judged(params._meta?.["claudecode/toolUseId"])).pipe(
        Effect.match({
          onSuccess: (value) => text(JSON.stringify(value ?? "Done.")),
          onFailure: ({ message }) => text(message, true),
        }),
      ),
      signal,
    )
  })
  return { [SERVER]: { type: "sdk" as const, name: SERVER, instance: server } }
}
