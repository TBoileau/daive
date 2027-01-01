import { type ChildProcess, fork } from "node:child_process"
import { fileURLToPath, pathToFileURL } from "node:url"
import { Failure } from "@daive/sdk/plugin"
import type { RunContext } from "@daive/sdk/server"
import { Cause, Effect, Exit, Queue, Schema } from "effect"
import { type FromDaive, FromScript, type Given } from "./scriptWire.ts"

const HOST = fileURLToPath(new URL("./scriptHost.ts", import.meta.url))

export interface ScriptJob extends Pick<RunContext, "act" | "say"> {
  /** The whole path of its file. */
  readonly file: string
  /** Where it works. */
  readonly folder: string
  readonly given: Given
}

const end = ({ pid }: ChildProcess) => {
  if (pid === undefined) return
  try {
    process.kill(-pid, "SIGKILL")
  } catch {
    // All of it ended already.
  }
}

/** How many lines are written at once. */
const SLICE = 1000

/** Runs a script in a process of its own, which ends with the effect whatever happens. */
export const runScript = Effect.fn("runScript")(function* (job: ScriptJob) {
  const said = yield* Queue.unbounded<FromScript, Failure>()
  let trouble = ""
  const host = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const child = fork(HOST, [], {
        cwd: job.folder,
        // A group of its own: what it starts ends with it.
        detached: true,
        execArgv: ["--experimental-strip-types", "--disable-warning=ExperimentalWarning"],
        stdio: ["ignore", "pipe", "pipe", "ipc"],
      })
      child.stdout?.on("data", (text: Buffer) => {
        Queue.offerUnsafe(said, { kind: "log", text: String(text).trimEnd() })
      })
      child.stderr?.on("data", (text: Buffer) => {
        trouble = (trouble + String(text)).slice(-2000)
        Queue.offerUnsafe(said, { kind: "log", text: String(text).trimEnd() })
      })
      child.on("message", (message) => {
        const read = Schema.decodeUnknownExit(FromScript)(message)
        if (Exit.isSuccess(read)) Queue.offerUnsafe(said, read.value)
        else Queue.failCauseUnsafe(said, Cause.fail(Failure.from(Cause.squash(read.cause))))
      })
      child.on("error", (error) => Queue.failCauseUnsafe(said, Cause.fail(Failure.from(error))))
      child.on("exit", (code) =>
        Queue.failCauseUnsafe(
          said,
          Cause.fail(Failure.of(trouble.trim() || `Its process ended with the code ${code}.`)),
        ),
      )
      return child
    }),
    (child) => Effect.sync(() => end(child)),
  )
  const tell = (message: FromDaive) =>
    Effect.sync(() => {
      if (host.connected) host.send(message)
    })

  yield* tell({ kind: "start", file: pathToFileURL(job.file).href, given: job.given })
  const write = Effect.fnUntraced(function* (logs: ReadonlyArray<string>) {
    for (let at = 0; at < logs.length; at += SLICE) yield* job.say(...logs.slice(at, at + SLICE))
  })
  while (true) {
    // All it said since: a script that logs in a loop is written in few times.
    const messages = yield* Queue.takeAll(said)
    let logs: Array<string> = []
    for (const message of messages) {
      if (message.kind === "log") {
        logs.push(message.text)
        continue
      }
      yield* write(logs)
      logs = []
      if (message.kind === "end") return message.value
      if (message.kind === "failed") return yield* Failure.of(message.problem)
      // A script may ask for several things at once.
      yield* job.act(message.action, message.input).pipe(
        Effect.matchEffect({
          onSuccess: (value) =>
            tell({ kind: "answer", id: message.id, value: value ?? null, problem: null }),
          onFailure: (failure) =>
            tell({ kind: "answer", id: message.id, value: null, problem: failure.message }),
        }),
        Effect.forkScoped,
      )
    }
    yield* write(logs)
  }
}, Effect.scoped)
