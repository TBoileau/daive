import { readdir } from "node:fs/promises"
import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { automations, waitingIn } from "../../shared/automations.ts"
import { core } from "../../shared/core.ts"
import { sessions } from "../../shared/sessions.ts"
import { makeFakeClaude } from "../../testing/FakeClaude.ts"
import { lastRun, notesOf, runsOf, until } from "../../testing/runs.ts"
import { ask, makeProject, NOTES, withDaive } from "../../testing/startForTest.ts"
import { starter } from "./runner.fixture.ts"

const STARTER = JSON.stringify(new URL("./runner.fixture.ts", import.meta.url).href)
const CONFIG = `import notes from ${NOTES}
import starter from ${STARTER}
export default { plugins: [notes({ greeting: "Hello" }), starter()] }`

const Writing = makeFakeClaude(({ act }) => act("notes.add", { note: "From a page" }))

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>, claude?: typeof Writing) =>
  withDaive(project.projectFolder, CONFIG, use, claude)
const start = (url: string, id: string, inputs = {}) =>
  ask(url, starter, (client) => client.Start({ id, inputs }))
const refusal = (url: string, id: string, inputs = {}) =>
  ask(url, starter, (client) => Effect.flip(client.Start({ id, inputs }))).then(String)

describe("what a plugin starts", () => {
  it("is a run of mine, and hands over its outputs", () =>
    daive(async (url) => {
      assert.deepStrictEqual(await start(url, "count"), { total: 1 })
      const run = await lastRun(url, "over")
      assert.deepStrictEqual([run.runnable, run.by], ["count", { type: "me" }])
      const scratch = run.folder.slice(0, run.folder.lastIndexOf("/"))
      assert.isEmpty(await readdir(scratch))
    }))

  it("asks me before it changes something", () =>
    daive(async (url) => {
      const started = start(url, "answer")
      const [{ id: entry } = { id: "" }] = waitingIn(await lastRun(url, "waiting"))
      assert.deepStrictEqual(await notesOf(url), ["Hello"])
      await ask(url, automations, (client) => client.AnswerRun({ entry, answer: "yes" }))
      await started
      assert.deepStrictEqual(await notesOf(url), ["Hello", "From a page"])
    }, Writing))

  it("is refused when there is no such thing, or its inputs are not right", () =>
    daive(async (url) => {
      assert.include(await refusal(url, "gone"), 'no task "gone"')
      assert.include(await refusal(url, "answer", { tone: 3 }), "tone")
      assert.isEmpty(await runsOf(url))
    }))

  it("says why it gives nothing", () =>
    daive(async (url) => {
      assert.include(await refusal(url, "greedy"), "does not declare")
    }))

  it("is not what only I may start, when Dave asks for it", () =>
    daive(async (url) => {
      await ask(url, core, (client) =>
        client.SaveSettings({ plugin: sessions.id, values: { dave: "allow" } }),
      )
      const id = await ask(url, sessions, (client) => client.OpenDave({ fresh: false }))
      const use = async (task: string) => {
        const text = `use daive.starter.Start ${JSON.stringify({ id: task, inputs: {} })}`
        await ask(url, sessions, (client) =>
          client.SendMessage({ id, text, images: [], page: null }),
        )
        await until(
          () => ask(url, sessions, (client) => client.ListSessions()),
          (all) => all.find((one) => one.id === id)?.state === "idle",
        )
      }
      await use("mine")
      assert.isEmpty(await runsOf(url))
      await use("count")
      assert.strictEqual((await runsOf(url))[0]?.by.type, "session")
      assert.strictEqual((await lastRun(url, "over")).status, "done")
    }))
})
