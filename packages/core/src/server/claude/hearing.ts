import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk"
import { literal } from "@daive/sdk/i18n"
import type { ThreadEntry, Told } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { cut } from "../cut.ts"
import { tagged, toldAs, toldIn } from "./tagged.ts"

/** How much of what a tool was given and gave is kept: a file may be long. */
export const KEPT = 20_000

type Tool = Extract<ThreadEntry, { readonly kind: "tool" }>

/** What is told with my words, which is not what I said: the page I look at, what it is about. */
const TOLD = /(?:\n*<daive-(item|page|told)>[\s\S]*?<\/daive-\1>\s*)+$/
export const withContext = (
  text: string,
  {
    page,
    item,
    told = [],
  }: {
    readonly page: { readonly href: string; readonly title: string } | null
    readonly item: string | null
    readonly told?: ReadonlyArray<Told> | undefined
  },
) =>
  [
    // First: a command is known by what the message starts with.
    text,
    item === null ? "" : tagged("daive-item", item),
    ...told.map(toldAs),
    page === null ? "" : tagged("daive-page", JSON.stringify(page)),
  ]
    .filter((part) => part !== "")
    .join("\n\n")

/** What Claude Code writes in my name, for itself. */
const ITS_OWN =
  /^<(system-reminder|local-command-[a-z]+|command-message|task-notification|bash-[a-z]+|user-prompt-submit-hook)>/

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null

const blocksOf = (content: unknown): ReadonlyArray<Readonly<Record<string, unknown>>> =>
  typeof content === "string"
    ? [{ type: "text", text: content }]
    : Array.isArray(content)
      ? content.filter(isRecord)
      : []

const textOf = (content: unknown) =>
  blocksOf(content)
    .flatMap(({ type, text }) => (type === "text" && typeof text === "string" ? [text] : []))
    .join("\n\n")

const MAIN = ["command", "file_path", "path", "pattern", "url", "query", "description", "skill"]

/** On what a tool is used: the one thing of its input that says it best. */
const targetOf = (input: unknown) => {
  if (!isRecord(input)) return ""
  const main = MAIN.map((name) => input[name]).find((value) => typeof value === "string")
  return typeof main === "string" ? (main.split("\n")[0] ?? "").slice(0, 300) : ""
}

/** What Claude Code writes of a command I typed, as I typed it. */
const typed = (text: string): string | null => {
  const [, name] = /<command-name>([\s\S]*?)<\/command-name>/.exec(text) ?? []
  const [, args = ""] = /<command-args>([\s\S]*?)<\/command-args>/.exec(text) ?? []
  return name === undefined ? null : `${name} ${args}`.trim()
}

/** A message as the SDK streams it, or as it reads it again in a transcript. */
type Message =
  | SDKMessage
  | {
      readonly type: string
      readonly uuid: string
      readonly message: unknown
      readonly parent_tool_use_id: string | null
    }

/** Follows what Claude Code says, and gives what each message adds to the conversation. */
export class Hearing {
  /** How many blocks of each message came whole: the SDK gives them one by one. */
  readonly #blocks = new Map<string, number>()
  readonly #tools = new Map<string, Tool>()
  /** The message being written, and its blocks so far. */
  #writing: { readonly id: string; readonly entries: Map<number, ThreadEntry> } | null = null
  readonly #nameOf: (tool: string) => string
  readonly #parts: { readonly replay: boolean }

  constructor(nameOf: (tool: string) => string, parts = { replay: false }) {
    this.#nameOf = nameOf
    this.#parts = parts
  }

  hear(message: Message, now: number | null): ReadonlyArray<ThreadEntry> {
    // What a subagent says is its own: the tool that started it gives its answer.
    if ("parent_tool_use_id" in message && message.parent_tool_use_id !== null) return []
    if (message.type === "stream_event" && "event" in message) {
      return this.#stream(message.event as unknown as Readonly<Record<string, unknown>>, now)
    }
    if (message.type === "assistant" && "message" in message) {
      return this.#whole(message.message, now)
    }
    if (message.type === "user" && "message" in message && isRecord(message.message)) {
      return this.#given(message.message.content, message.uuid ?? "", now)
    }
    if ("subtype" in message && message.subtype === "compact_boundary") {
      const text = SessionsMessages.text("compacted")
      return [{ kind: "note", id: message.uuid, at: now, tone: "quiet", text }]
    }
    if ("subtype" in message && message.subtype === "local_command_output") {
      return [{ kind: "claude", id: message.uuid, at: now, text: message.content, writing: false }]
    }
    return []
  }

  /** What was under way when it was cut: nothing more will come of it. */
  cut(): ReadonlyArray<ThreadEntry> {
    const tools = [...this.#tools.values()].map((tool) => ({ ...tool, status: "failed" as const }))
    const written = [...(this.#writing?.entries.values() ?? [])].flatMap((entry) =>
      "writing" in entry && entry.writing ? [{ ...entry, writing: false }] : [],
    )
    this.#tools.clear()
    this.#writing = null
    return [...written, ...tools]
  }

  #stream(event: Readonly<Record<string, unknown>>, at: number | null) {
    if (event.type === "message_start" && isRecord(event.message)) {
      this.#writing = { id: String(event.message.id), entries: new Map() }
      return []
    }
    const index = Number(event.index)
    const writing = this.#writing
    if (writing === null || Number.isNaN(index)) return []
    const id = `${writing.id}:${index}`
    if (event.type === "content_block_start" && isRecord(event.content_block)) {
      const { type } = event.content_block
      // A tool comes whole, once its input is.
      if (type !== "text" && type !== "thinking") return []
      const entry: ThreadEntry =
        type === "text"
          ? { kind: "claude", id, at, text: "", writing: true }
          : { kind: "thinking", id, at, text: "", ms: null, writing: true }
      writing.entries.set(index, entry)
      return type === "text" ? [] : [entry]
    }
    const before = writing.entries.get(index)
    if (before === undefined || (before.kind !== "claude" && before.kind !== "thinking")) return []
    if (event.type === "content_block_delta" && isRecord(event.delta)) {
      const { text, thinking } = event.delta
      const added = typeof text === "string" ? text : typeof thinking === "string" ? thinking : ""
      if (added === "") return []
      const entry = { ...before, text: before.text + added }
      writing.entries.set(index, entry)
      return [entry]
    }
    if (event.type === "content_block_stop") {
      const ms = at === null || before.at === null ? null : at - before.at
      const entry = { ...before, writing: false, ...(before.kind === "thinking" ? { ms } : {}) }
      writing.entries.set(index, entry)
      return [entry]
    }
    return []
  }

  #whole(message: unknown, at: number | null) {
    if (!isRecord(message)) return []
    const messageId = String(message.id)
    return blocksOf(message.content).flatMap((block): ReadonlyArray<ThreadEntry> => {
      const index = this.#blocks.get(messageId) ?? 0
      this.#blocks.set(messageId, index + 1)
      const id = `${messageId}:${index}`
      const streamed =
        this.#writing?.id === messageId ? this.#writing.entries.get(index) : undefined
      const since = streamed?.at ?? at
      switch (block.type) {
        case "text": {
          const text = String(block.text)
          return text.trim() === "" ? [] : [{ kind: "claude", id, at: since, text, writing: false }]
        }
        case "thinking": {
          const ms = streamed?.kind === "thinking" ? streamed.ms : null
          const text = String(block.thinking ?? "")
          // Read again, one that says nothing is nothing.
          if (text === "" && streamed === undefined) return []
          return [{ kind: "thinking", id, at: since, text, ms, writing: false }]
        }
        case "tool_use": {
          const tool: Tool = {
            ...{ kind: "tool", id: String(block.id), at, tool: this.#nameOf(String(block.name)) },
            input: cut(JSON.stringify(block.input ?? {}, null, 2), KEPT),
            target: targetOf(block.input),
            status: "running",
            output: "",
          }
          this.#tools.set(tool.id, tool)
          return [tool]
        }
        default:
          return []
      }
    })
  }

  #given(content: unknown, uuid: string, at: number | null) {
    const blocks = blocksOf(content)
    const ended = blocks.flatMap((block): ReadonlyArray<ThreadEntry> => {
      if (block.type !== "tool_result") return []
      const tool = this.#tools.get(String(block.tool_use_id))
      if (tool === undefined) return []
      this.#tools.delete(tool.id)
      const status = block.is_error === true ? "failed" : "done"
      return [{ ...tool, status, output: cut(textOf(block.content), KEPT) }]
    })
    // What I say is written when I send it.
    if (ended.length > 0 || !this.#parts.replay) return ended
    const text = textOf(content)
    if (text.startsWith("[Request interrupted")) {
      const words = SessionsMessages.text("interrupted")
      return [{ kind: "note" as const, id: uuid, at, tone: "quiet" as const, text: words }]
    }
    const [, printed] = /<local-command-stdout>([\s\S]*?)<\/local-command-stdout>/.exec(text) ?? []
    if (printed !== undefined) {
      return printed.trim() === ""
        ? []
        : [{ kind: "note" as const, id: uuid, at, tone: "quiet" as const, text: literal(printed) }]
    }
    const images = blocks.filter(({ type }) => type === "image").length
    // With images it is mine, and what is told came with it.
    const told = images === 0 ? toldIn(text) : null
    if (told !== null) return [{ kind: "told" as const, id: uuid, at, ...told }]
    const mine = typed(text) ?? text.replace(TOLD, "")
    // What Claude Code tells itself is not what I said.
    if ((mine === "" && images === 0) || ITS_OWN.test(mine)) return []
    return [{ kind: "me" as const, id: uuid, at, text: mine, images }]
  }
}
