/**
 * The process a script runs in, started by `runScript`. It talks with Daive through IPC and nothing
 * else: what it does in the services goes through the plugins, with my permissions.
 */
import { registerHooks } from "node:module"
import { setImmediate } from "node:timers/promises"
import { format } from "node:util"
import { Worker } from "node:worker_threads"
import type { Script, ScriptContext } from "@daive/sdk/script"
import type { FromDaive, FromScript, Given } from "./scriptWire.ts"

// A project that only installed plugins has no `@daive/sdk` of its own.
const GIVEN = { specifier: "@daive/sdk/script", url: import.meta.resolve("@daive/sdk/script") }
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === GIVEN.specifier
      ? { url: GIVEN.url, shortCircuit: true }
      : next(specifier, context),
})

const say = (message: FromScript) =>
  new Promise<void>((resolve, reject) => {
    process.send?.(message, (error: Error | null) => (error === null ? resolve() : reject(error)))
  })

type Answer = Extract<FromDaive, { kind: "answer" }>
const waiting = new Map<number, (answer: Answer) => void>()
const unheard = new Set<Promise<Answer>>()
let asked = 0

const act = async (action: string, input: object = {}) => {
  const written = JSON.stringify(input)
  if (typeof action !== "string" || written === undefined) {
    throw new Error("act() takes the name of an action, then what it is given.")
  }
  asked += 1
  const id = asked
  const answer = new Promise<Answer>((resolve) => waiting.set(id, resolve))
  unheard.add(answer)
  await say({ kind: "act", id, action, input: JSON.parse(written) })
  const { value, problem } = await answer
  unheard.delete(answer)
  if (problem !== null) throw new Error(problem)
  return value
}

/** Waits for what the script asked and did not wait for: it ends once all it does is done. */
const settled = async () => {
  do {
    await Promise.all(unheard)
    // One that is refused and that nobody hears ends the process here, which says why.
    await setImmediate()
  } while (unheard.size > 0)
}

const run = async (file: string, given: Given) => {
  const { default: script }: { default?: Script } = await import(file)
  if (typeof script !== "function") {
    throw new Error("It exports no script by default: see defineScript of @daive/sdk/script.")
  }
  const log: ScriptContext["log"] = (...words) => void say({ kind: "log", text: format(...words) })
  const value = await script({ ...given, act, log })
  await settled()
  // What JSON has no word for is refused here, where it can be said.
  const written = JSON.stringify(value ?? null)
  await say({ kind: "end", value: written === undefined ? null : JSON.parse(written) })
}

process.on("message", (message: FromDaive) => {
  if (message.kind === "answer") {
    waiting.get(message.id)?.(message)
    waiting.delete(message.id)
    return
  }
  run(message.file, message.given)
    .catch((error: unknown) =>
      say({ kind: "failed", problem: error instanceof Error ? error.message : String(error) }),
    )
    .finally(() => process.exit())
})
// Daive is gone: nobody would answer any more. A loop that never ends hears it from no event.
process.on("disconnect", () => process.exit(1))
new Worker(
  `const daive = process.ppid
  setInterval(() => process.ppid === daive || process.kill(process.pid, "SIGKILL"), 1000)`,
  { eval: true },
).unref()
