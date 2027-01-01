/**
 * The process a script runs in, started by `runScript`. It talks with Daive through IPC and nothing
 * else: what it does in the services goes through the plugins, with my permissions.
 */
import { format } from "node:util"
import type { Script, ScriptContext } from "@daive/sdk/script"
import type { FromDaive, FromScript } from "./scriptWire.ts"

const say = (message: FromScript) =>
  new Promise<void>((resolve, reject) => {
    process.send?.(message, (error: Error | null) => (error === null ? resolve() : reject(error)))
  })

const waiting = new Map<number, (answer: Extract<FromDaive, { kind: "answer" }>) => void>()
let asked = 0

const act: ScriptContext["act"] = async (action, input = {}) => {
  asked += 1
  const id = asked
  const answer = new Promise<Extract<FromDaive, { kind: "answer" }>>((resolve) =>
    waiting.set(id, resolve),
  )
  await say({ kind: "act", id, action, input })
  const { value, problem } = await answer
  waiting.delete(id)
  if (problem !== null) throw new Error(problem)
  return value
}

const run = async ({ file, event }: Extract<FromDaive, { kind: "start" }>) => {
  const { default: script }: { default?: Script } = await import(file)
  if (typeof script !== "function") {
    throw new Error("It exports no script by default: see defineScript of @daive/sdk/script.")
  }
  await script({
    event,
    inputs: {},
    variables: {},
    item: null,
    act,
    log: (...words) => void say({ kind: "log", text: format(...words) }),
  })
}

process.on("message", (message: FromDaive) => {
  if (message.kind === "answer") return waiting.get(message.id)?.(message)
  run(message).then(
    () => say({ kind: "end", problem: null }).then(() => process.exit(0)),
    (error: unknown) =>
      say({ kind: "end", problem: error instanceof Error ? error.message : String(error) }).then(
        () => process.exit(1),
      ),
  )
})
// Daive is gone: nobody would answer any more.
process.on("disconnect", () => process.exit(1))
