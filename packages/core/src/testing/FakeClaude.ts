import { Clock, Effect, Layer } from "effect"
import { type AgentJob, ClaudeCode } from "../server/claude/ClaudeCode.ts"

const HOUR = 60 * 60 * 1000

/** Reads what its event is about, then comments it, when it may. */
const readAndComment = Effect.fnUntraced(function* ({ event, actions, act, say }: AgentJob) {
  const may = (action: string) => actions.some(({ id }) => id === action)
  const subject = event?.data
  if (typeof subject !== "object" || subject === null || !("id" in subject)) {
    return yield* say("There is nothing to look at.")
  }
  yield* say(`I look at ${event?.title}.`)
  if (may("issues.read")) yield* act("issues.read", { id: subject.id })
  if (may("issues.comment")) {
    const body = "A simulated agent read this issue: it is clear, and ready to be worked on."
    yield* act("issues.comment", { id: subject.id, body })
  }
  yield* say("I am done.")
})

/** A Claude Code that is not one: nothing is started, and nobody's account is read. */
export const makeFakeClaude = (run: ClaudeCode["Service"]["run"] = readAndComment) =>
  Layer.succeed(
    ClaudeCode,
    ClaudeCode.of({
      run: (job) => Effect.andThen(job.started(Effect.void), run(job)),
      quotas: Effect.map(Clock.currentTimeMillis, (now) => [
        { kind: "session", model: null, used: 38, resetsAt: now + 2 * HOUR },
        { kind: "week", model: null, used: 62, resetsAt: now + 75 * HOUR },
      ]),
    }),
  )

export const FakeClaude = makeFakeClaude()
