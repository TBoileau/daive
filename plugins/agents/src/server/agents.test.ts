import { type ClaudeJob, Contracts, type RunContext, runnableContract } from "@daive/sdk/server"
import { memoryFiles, pluginServices } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { RpcTest } from "effect/rpc"
import { NEW_AGENT } from "../shared/agent.ts"
import { agents } from "../shared/plugin.ts"
import { answers } from "./index.ts"

describe("an agent", () => {
  it.effect("is a file, that Claude Code is told", () => {
    const { files, layer } = memoryFiles()
    const asked: Array<ClaudeJob> = []
    return Effect.gen(function* () {
      const ask = yield* RpcTest.makeClient(agents.rpcs)
      const agent = {
        ...NEW_AGENT,
        ...{ name: "Triage", model: "opus", tools: ["Bash"], on: ["issues.issues"] },
        ...{ actions: ["issues.comment"], source: "Read the issue." },
      }
      const id = yield* ask.SaveAgent({ id: null, was: null, agent })
      assert.strictEqual(
        files.get("daive/agents/triage.md"),
        "---\nname: Triage\non:\n  - issues.issues\nactions:\n  - issues.comment\nmodel: opus\ntools:\n  - Bash\n---\n\nRead the issue.\n",
      )
      const [kind] = yield* Contracts.use((contracts) => contracts.sources(runnableContract))
      const [saved] = (yield* ask.ListAgents()).found
      const context = {
        digest: saved?.version,
        claude: (job: ClaudeJob) => Effect.sync(() => void asked.push(job)),
      } as unknown as RunContext
      yield* kind?.run(id, context) ?? Effect.die("It serves none.")
      assert.deepStrictEqual(asked, [
        { instructions: "Read the issue.\n", model: "opus", tools: ["Bash"], outputs: [] },
      ])
      yield* ask.RemoveAgent({ id })
      assert.isEmpty((yield* ask.ListAgents()).found)
    }).pipe(
      Effect.scoped,
      Effect.provide(
        answers().pipe(Layer.provideMerge(layer), Layer.provideMerge(pluginServices("agents"))),
      ),
    )
  })
})
