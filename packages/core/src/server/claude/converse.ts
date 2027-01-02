import {
  type CanUseTool,
  getSessionMessages,
  type HookCallback,
  type Options,
  query,
  type SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk"
import { Failure } from "@daive/sdk/plugin"
import { Cause, Clock, Deferred, Effect, Exit, Queue, Schema, Stream } from "effect"
import type { SessionMode } from "../../shared/sessions.ts"
import { READING, type ToolRules, withDefaults } from "../../shared/toolRules.ts"
import { TOOL_NAMES } from "../../shared/tools.ts"
import { isAction, nameOfAction, serverOf } from "./actionServer.ts"
import type { Talk, TalkJob } from "./ClaudeCode.ts"
import { Hearing, withContext } from "./hearing.ts"
import { isolated, ownEnv } from "./isolated.ts"
import { followRules, isOutside, permissionsOf, rulesOf, turnAuto } from "./permissions.ts"

/** What is written while it is said: often enough to read along, no more. */
const PACE = 60

const Questions = Schema.Struct({
  questions: Schema.Array(
    Schema.Struct({
      question: Schema.String,
      header: Schema.optional(Schema.String),
      multiSelect: Schema.optional(Schema.Boolean),
      options: Schema.Array(
        Schema.Struct({ label: Schema.String, description: Schema.optional(Schema.String) }),
      ),
    }),
  ),
})

const attempt = <A>(run: () => Promise<A>) => Effect.tryPromise({ try: run, catch: Failure.from })

/** In a copy of a repository, what is followed is what the person trusted: not what its branch has. */
const sourcesOf = ({ folder, trusted }: Pick<TalkJob, "folder" | "trusted">) =>
  trusted === null
    ? { settingSources: ["user" as const] }
    : {
        settingSources: ["user" as const, "project" as const, "local" as const],
        ...(trusted === folder ? {} : { projectConfigRoot: trusted }),
      }

/** The Agent SDK has it, and its types do not say so. */
interface Cancelling {
  readonly cancelAsyncMessage?: (id: string) => Promise<boolean>
}

/** A conversation with Claude Code, through its Agent SDK: its process lives as long as the scope. */
export const converse = Effect.fn("converse")(function* (job: TalkJob) {
  const run = Effect.runPromiseWith(yield* Effect.context<never>())
  const told = yield* Queue.unbounded<SDKUserMessage, Cause.Done>()
  const ruled = yield* Deferred.make<void>()
  const names = new Map((yield* job.actions).map(({ id }) => [nameOfAction(id), id]))
  const hearing = new Hearing((tool) => names.get(tool) ?? tool)
  /** The calls Claude Code did not decide on by itself. */
  const handed = new Set<string>()
  let mode: SessionMode = job.mode
  /** The last thing said: a plan that does not come with its words is what was just said. */
  let lastWords = ""

  const canUseTool: CanUseTool = async (tool, input, { signal, ...context }) => {
    handed.add(context.toolUseID)
    // Daive asks for these itself, with what the plugin says they change.
    if (isAction(tool)) return { behavior: "allow" }
    const refused = (words: string) =>
      words === ""
        ? { behavior: "deny" as const, message: "The person refused.", interrupt: true }
        : { behavior: "deny" as const, message: `The person refused: ${words}` }
    if (tool === "AskUserQuestion") {
      const read = Schema.decodeUnknownExit(Questions)(input)
      if (Exit.isFailure(read)) return { behavior: "deny", message: "It cannot be read." }
      const reply = await run(
        job.ask({
          type: "question",
          questions: read.value.questions.map((one) => ({
            header: one.header ?? "",
            text: one.question,
            many: one.multiSelect === true,
            options: one.options.map(({ label, description = "" }) => ({ label, description })),
          })),
        }),
        { signal },
      )
      return reply.type === "answers"
        ? { behavior: "allow", updatedInput: { ...input, answers: reply.answers } }
        : { behavior: "deny", message: "The person did not answer: go on without, or stop." }
    }
    if (tool === "ExitPlanMode") {
      const plan = typeof input.plan === "string" ? input.plan : lastWords
      const reply = await run(job.ask({ type: "plan", plan }), { signal })
      if (reply.type !== "approved") {
        return {
          behavior: "deny",
          message:
            reply.type === "no" && reply.words !== ""
              ? `The person wants the plan changed: ${reply.words}`
              : "The person wants to keep planning.",
        }
      }
      mode = reply.mode
      // Claude Code says nothing of a mode it is given here.
      await run(Effect.andThen(job.heard({ type: "mode", mode }), Effect.ignore(enforce)))
      return {
        behavior: "allow",
        updatedInput: input,
        updatedPermissions: [{ type: "setMode", mode, destination: "session" }],
      }
    }
    const reply = await run(job.ask({ type: "tool", tool, input, rules: rulesOf(tool, context) }), {
      signal,
    })
    return reply.type === "no" ? refused(reply.words) : { behavior: "allow" }
  }
  const beforeRead: HookCallback = async (event) => {
    if (event.hook_event_name !== "PreToolUse") return {}
    const { tool_name: tool, tool_input: input } = event
    if (!READING.includes(tool) || !isOutside(job.folder, tool, input)) return {}
    const permission = await run(job.readOutside)
    // Asked, Claude Code does it by itself.
    return permission === "ask"
      ? {}
      : {
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: permission,
            permissionDecisionReason:
              permission === "deny"
                ? "The person never allows to read out of this folder."
                : "The person allows it.",
          },
        }
  }

  const prompt = async function* (): AsyncGenerator<SDKUserMessage> {
    await run(Deferred.await(ruled))
    while (true) {
      const next = await run(Effect.exit(Queue.take(told)))
      if (Exit.isFailure(next)) return
      yield next.value
    }
  }
  const options: Options = {
    // In a terminal, a session has what the person set up for Claude Code: here too, if they want.
    ...(job.mine ? { env: ownEnv(), ...sourcesOf(job) } : isolated()),
    persistSession: true,
    ...(job.begun ? { resume: job.id } : { sessionId: job.id }),
    cwd: job.folder,
    systemPrompt: { type: "preset", preset: "claude_code", append: job.instructions },
    mcpServers: serverOf(
      job,
      (call) => typeof call === "string" && !handed.has(call),
      (effect, signal) => run(effect, { signal }),
    ),
    hooks: { PreToolUse: [{ hooks: [beforeRead] }] },
    includePartialMessages: true,
    ...(job.tools === undefined ? {} : { tools: [...job.tools] }),
    permissionMode: mode,
    askWhenAutoModeCannotCheck: true,
    canUseTool,
    ...(job.model === null ? {} : { model: job.model }),
  }
  const claude = yield* Effect.acquireRelease(
    Effect.try({ try: () => query({ prompt: prompt(), options }), catch: Failure.from }),
    (claude) => Effect.sync(() => claude.close()),
  )
  const enforce = yield* followRules(
    claude,
    job.rules,
    (rules: ToolRules) => ({
      permissions: permissionsOf(mode === "auto" ? rules : withDefaults(rules, TOOL_NAMES)),
    }),
    ruled,
  )

  const shown = new Map<string, number>()
  /** What Claude Code says is for all it did since it started. */
  let paid = 0
  yield* Stream.fromAsyncIterable(claude, Failure.from).pipe(
    Stream.runForEach(
      Effect.fnUntraced(function* (message) {
        const now = yield* Clock.currentTimeMillis
        for (const entry of hearing.hear(message, now)) {
          if (entry.kind === "claude") lastWords = entry.text
          if ("writing" in entry && entry.writing) {
            if (now - (shown.get(entry.id) ?? 0) < PACE) continue
            shown.set(entry.id, now)
          } else shown.delete(entry.id)
          yield* job.heard({ type: "entry", entry })
        }
        if (message.type === "system" && message.subtype === "status") {
          const now = message.permissionMode
          if (
            now !== undefined &&
            now !== mode &&
            now !== "bypassPermissions" &&
            now !== "dontAsk"
          ) {
            mode = now
            yield* job.heard({ type: "mode", mode })
          }
        }
        if (message.type === "system" && message.subtype === "background_tasks_changed") {
          yield* job.heard({ type: "background", count: message.tasks.length })
        }
        if (message.type !== "result") return
        for (const entry of hearing.cut()) yield* job.heard({ type: "entry", entry })
        const problem =
          message.subtype === "success"
            ? message.is_error
              ? message.result
              : null
            : (message.errors[0] ?? message.subtype)
        const cost = Math.max(0, message.total_cost_usd - paid)
        paid = Math.max(paid, message.total_cost_usd)
        yield* job.heard({ type: "ended", problem, cost })
      }),
    ),
    Effect.onExit((exit) =>
      Effect.andThen(
        Effect.forEach(hearing.cut(), (entry) => job.heard({ type: "entry", entry })),
        job.heard({
          type: "gone",
          problem:
            Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)
              ? Failure.reasonOf(exit.cause)
              : null,
        }),
      ),
    ),
    Effect.ignore,
    Effect.forkScoped,
  )

  return {
    say: ({ id, text, images, ...context }) =>
      Effect.sync(() => {
        const words = withContext(text, context)
        Queue.offerUnsafe(told, {
          type: "user",
          // The SDK types it as a UUID, which it is.
          uuid: id as `${string}-${string}-${string}-${string}-${string}`,
          parent_tool_use_id: null,
          message: {
            role: "user",
            content:
              images.length === 0
                ? words
                : [
                    ...images.map(({ type, data }) => ({
                      type: "image" as const,
                      source: { type: "base64" as const, media_type: type, data },
                    })),
                    ...(words === "" ? [] : [{ type: "text" as const, text: words }]),
                  ],
          },
        })
      }),
    interrupt: Effect.fnUntraced(function* (queued) {
      const { cancelAsyncMessage: cancel } = claude as Cancelling
      // What waits is read once the turn is stopped, and starts another one.
      const cancelled = yield* Effect.filter(queued, (id) =>
        cancel === undefined
          ? Effect.succeed(false)
          : Effect.orElseSucceed(
              attempt(() => cancel.call(claude, id)),
              () => false,
            ),
      )
      yield* attempt(() => claude.interrupt())
      return cancelled
    }),
    setModel: (model) => attempt(() => claude.setModel(model ?? undefined)),
    setMode: Effect.fnUntraced(function* (next) {
      if (next === "auto") yield* turnAuto(claude)
      else yield* attempt(() => claude.setPermissionMode(next))
      mode = next
      yield* enforce
    }),
    commands: Effect.map(
      attempt(() => claude.supportedCommands()),
      (all) =>
        all.map(({ name, description, argumentHint }) => ({
          ...{ name, description },
          hint: argumentHint,
        })),
    ),
  } satisfies Talk
})

/** What was said in a session, from the transcript Claude Code keeps of it. */
export const historyOf = Effect.fn("historyOf")(function* (
  id: string,
  folder: string,
  actions: ReadonlyArray<string>,
) {
  const messages = yield* attempt(() =>
    getSessionMessages(id, { dir: folder, includeSystemMessages: true }),
  )
  const names = new Map(actions.map((action) => [nameOfAction(action), action]))
  const hearing = new Hearing((tool) => names.get(tool) ?? tool, { replay: true })
  const entries = messages.flatMap((message) => hearing.hear(message, null))
  // One that ran is written once, as it ended.
  return [...new Map([...entries, ...hearing.cut()].map((entry) => [entry.id, entry])).values()]
})
