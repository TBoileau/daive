import { fork } from "node:child_process"
import { fileURLToPath, pathToFileURL } from "node:url"
import { Failure } from "@daive/sdk/plugin"
import type { ScriptContext } from "@daive/sdk/script"
import { Cause, Effect, Exit, Queue, Schema } from "effect"
import { type FromDaive, FromScript } from "./scriptWire.ts"

const HOST = fileURLToPath(new URL("./scriptHost.ts", import.meta.url))

export interface ScriptJob {
  /** The whole path of its file. */
  readonly file: string
  readonly projectFolder: string
  readonly event: ScriptContext["event"]
  readonly act: (action: string, input: unknown) => Effect.Effect<unknown, Failure>
  readonly log: (...texts: ReadonlyArray<string>) => Effect.Effect<void>
}

/** Runs a script in a process of its own, which ends with the effect whatever happens. */
export const runScript = Effect.fn("runScript")(function* (job: ScriptJob) {
  const said = yield* Queue.unbounded<FromScript, Failure>()
  let trouble = ""
  const host = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const child = fork(HOST, [], {
        cwd: job.projectFolder,
        execArgv: ["--experimental-strip-types", "--disable-warning=ExperimentalWarning"],
        stdio: ["ignore", "pipe", "pipe", "ipc"],
      })
      child.stdout?.on("data", (text: Buffer) => {
        Queue.offerUnsafe(said, { kind: "log", text: String(text).trimEnd() })
      })
      child.stderr?.on("data", (text: Buffer) => {
        trouble = (trouble + String(text)).slice(-2000)
      })
      child.on("message", (message) => {
        const read = Schema.decodeUnknownExit(FromScript)(message)
        if (Exit.isSuccess(read)) Queue.offerUnsafe(said, read.value)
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
    (child) => Effect.sync(() => void child.kill("SIGKILL")),
  )
  const tell = (message: FromDaive) =>
    Effect.sync(() => {
      if (host.connected) host.send(message)
    })

  yield* tell({ kind: "start", file: pathToFileURL(job.file).href, event: job.event })
  while (true) {
    // All it said since: a script that logs in a loop is written in few times.
    const messages = yield* Queue.takeAll(said)
    let logs: Array<string> = []
    for (const message of messages) {
      if (message.kind === "log") {
        logs.push(message.text)
        continue
      }
      if (logs.length > 0) yield* job.log(...logs)
      logs = []
      if (message.kind === "end") {
        return message.problem === null ? undefined : yield* Failure.of(message.problem)
      }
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
    if (logs.length > 0) yield* job.log(...logs)
  }
}, Effect.scoped)
