import { Failure } from "@daive/sdk/plugin"
import { Clock, Effect, Exit, Fiber, Layer } from "effect"
import { type AgentJob, ClaudeCode, type TalkJob } from "../server/claude/ClaudeCode.ts"
import { toldIn } from "../server/claude/tagged.ts"
import type { ThreadEntry, Told } from "../shared/sessions.ts"
import { followWith } from "./followWith.ts"

const HOUR = 60 * 60 * 1000

/** Reads the issue it works on, then comments it, when it may. */
const readAndComment = Effect.fnUntraced(function* ({ event, item, actions, act, say }: AgentJob) {
  const may = (action: string) => actions.some(({ id }) => id === action)
  const subject = item ?? event?.data
  if (typeof subject !== "object" || subject === null || !("id" in subject)) {
    yield* say("There is nothing to look at.")
    return null
  }
  yield* say(`I look at ${item?.title ?? event?.title}.`)
  if (may("issues.read")) yield* act("issues.read", { id: subject.id })
  if (may("issues.comment")) {
    const body = "A simulated agent read this issue: it is clear, and ready to be worked on."
    yield* act("issues.comment", { id: subject.id, body })
  }
  yield* say("I am done.")
  return null
})

/** What was said in each simulated session: nothing keeps a transcript of them. */
type Transcripts = Map<string, Map<string, ThreadEntry>>

/** Answers each message by what it is: “run …” uses a tool, “ask …” asks, “plan …” plans. */
const talk = (transcripts: Transcripts) =>
  Effect.fnUntraced(function* (job: TalkJob) {
    const scope = yield* Effect.scope
    const said = transcripts.get(job.id) ?? new Map<string, ThreadEntry>()
    transcripts.set(job.id, said)
    let turn: Fiber.Fiber<void> | null = null
    /** The one that is answered now, and those taken back before they were. */
    let current: string | null = null
    const turns = new Map<string, Fiber.Fiber<void>>()
    const cancelled = new Set<string>()
    let count = said.size
    const put = (entry: ThreadEntry) => {
      said.set(entry.id, entry)
      return job.heard({ type: "entry", entry })
    }
    const nextId = () => {
      count += 1
      return `${job.id}:${count}`
    }
    const write = Effect.fnUntraced(function* (text: string) {
      const at = yield* Clock.currentTimeMillis
      const entry = { kind: "claude", id: nextId(), at } as const
      const words = text.split(" ")
      for (let n = 4; n < words.length; n += 4) {
        yield* put({ ...entry, text: words.slice(0, n).join(" "), writing: true })
        yield* Effect.sleep("40 millis")
      }
      yield* put({ ...entry, text, writing: false })
    })
    const use = Effect.fnUntraced(function* (tool: string, input: unknown, target: string) {
      const entry = {
        ...({ kind: "tool", id: nextId(), at: yield* Clock.currentTimeMillis } as const),
        ...{ tool, input: JSON.stringify(input, null, 2), target },
      }
      yield* put({ ...entry, status: "running", output: "" })
      const reply = yield* job.ask({ type: "tool", tool, input, rules: [`${tool}(${target}:*)`] })
      const allowed = reply.type === "yes" || reply.type === "always"
      yield* put({
        ...entry,
        status: allowed ? "done" : "failed",
        output: allowed ? "Simulated: nothing ran." : "The person refused.",
      })
      return allowed
    })
    const act = Effect.fnUntraced(function* (tool: string, input: unknown) {
      const entry = {
        ...({ kind: "tool", id: nextId(), at: yield* Clock.currentTimeMillis } as const),
        ...{ tool, input: JSON.stringify(input, null, 2), target: "" },
      }
      yield* put({ ...entry, status: "running", output: "" })
      const exit = yield* Effect.exit(job.act(tool, input, false))
      const done = Exit.isSuccess(exit)
      yield* put({
        ...entry,
        status: done ? "done" : "failed",
        output: done
          ? (JSON.stringify(exit.value) ?? "")
          : new Failure({ reason: Failure.reasonOf(exit.cause) }).message,
      })
      return exit
    })
    const { followed, happened } = followWith(act, write)
    const answer = Effect.fnUntraced(function* (text: string) {
      const [verb = "", ...rest] = text.trim().split(/\s+/)
      // “Use …” in a sentence names no tool.
      const isTool = rest[0]?.includes(".") === true && /^\{|^$/.test(rest[1] ?? "")
      switch (verb.toLowerCase() === "use" && !isTool ? "" : verb.toLowerCase()) {
        case "run":
          yield* write("I run it.")
          return yield* (yield* use("Bash", { command: rest.join(" ") }, rest.join(" ")))
            ? write("It is done, and nothing was touched: I am a simulated Claude.")
            : write("I do not run it, then.")
        case "ask": {
          const reply = yield* job.ask({
            type: "question",
            questions: [
              {
                ...{ header: "Scope", text: "What do I look at first?", many: false },
                options: [
                  { label: "The tests", description: "What fails, and why." },
                  { label: "The code", description: "How it is made." },
                ],
              },
            ],
          })
          return yield* write(
            reply.type === "answers"
              ? `Then I start with: ${Object.values(reply.answers).join(", ")}.`
              : "I go on without an answer.",
          )
        }
        case "plan": {
          const reply = yield* job.ask({
            type: "plan",
            plan: "## Plan\n\n1. Read what is there.\n2. Change it.\n3. Check that it holds.",
          })
          return yield* write(
            reply.type === "approved" ? "I follow the plan." : "I keep thinking about it.",
          )
        }
        case "use": {
          const [tool = "", ...json] = rest
          const exit = yield* act(tool, json.length === 0 ? {} : JSON.parse(json.join(" ")))
          return yield* write(Exit.isSuccess(exit) ? "It is done." : "It could not be done.")
        }
        case "follow":
          return yield* followed(rest)
        default:
          return yield* write(
            `I am a simulated Claude: I heard “${text.trim()}”. Say **run**, **ask** or **plan** to see what I ask you.`,
          )
      }
    })
    const hearTold = ({ from, ended, text }: Told) =>
      from.type === "daive"
        ? text.startsWith("[")
          ? happened(JSON.parse(text))
          : write("I go on.")
        : ended === null && /^(run|ask|plan) /.test(text)
          ? answer(text)
          : write(
              ended === null
                ? `I heard @session/${from.id}.`
                : `@run/${from.id} ended: I read its result, and go on.`,
            )
    return {
      say: ({ id, text, images }) =>
        Effect.gen(function* () {
          const at = yield* Clock.currentTimeMillis
          const told = toldIn(text)
          said.set(
            id,
            told === null
              ? { kind: "me", id, at, text, images: images.length }
              : { kind: "told", id, at, ...told },
          )
          const before = turn
          turn = yield* Effect.gen(function* () {
            if (before !== null) yield* Fiber.await(before)
            if (cancelled.has(id)) return
            current = id
            yield* (told === null ? answer(text) : hearTold(told)).pipe(
              Effect.ensuring(
                Effect.suspend(() => {
                  current = null
                  return job.heard({ type: "ended", problem: null, cost: 1 })
                }),
              ),
            )
          }).pipe(Effect.forkIn(scope))
          turns.set(id, turn)
        }),
      interrupt: (queued) =>
        Effect.suspend(() => {
          const back = queued.filter((id) => id !== current && turns.has(id))
          for (const id of back) cancelled.add(id)
          const now = current === null ? undefined : turns.get(current)
          return Effect.as(now === undefined ? Effect.void : Fiber.interrupt(now), back)
        }),
      setModel: () => Effect.void,
      setMode: () => Effect.void,
      commands: Effect.succeed([
        { name: "review", description: "Review the changes", hint: "[branch]" },
        { name: "compact", description: "Make the conversation shorter", hint: "" },
      ]),
    } satisfies Effect.Success<ReturnType<ClaudeCode["Service"]["converse"]>>
  })

/** A Claude Code that is not one: nothing is started, and nobody's account is read. */
export const makeFakeClaude = (run: ClaudeCode["Service"]["run"] = readAndComment) =>
  Layer.sync(ClaudeCode, () => {
    const transcripts: Transcripts = new Map()
    return ClaudeCode.of({
      run: (job) =>
        job.started(Effect.void).pipe(Effect.andThen(run(job)), Effect.tap(job.spent(1))),
      converse: talk(transcripts),
      history: (id) => Effect.sync(() => [...(transcripts.get(id)?.values() ?? [])]),
      quotas: Effect.map(Clock.currentTimeMillis, (now) => [
        { kind: "session", model: null, used: 38, resetsAt: now + 2 * HOUR },
        { kind: "week", model: null, used: 62, resetsAt: now + 75 * HOUR },
      ]),
    })
  })

export const FakeClaude = makeFakeClaude()
