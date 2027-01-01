import { Stream } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { sessions, type ThreadEntry } from "../../shared/sessions.ts"
import { shownBy } from "../../shared/shownBy.ts"
import { work } from "../../shared/work.ts"
import { addNote, CONFIG, until } from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>) => withDaive(project.projectFolder, CONFIG, use)

type Used = Extract<ThreadEntry, { readonly kind: "tool" }>

/** What a tool gave in a new session, as its conversation keeps it. */
const use = async (url: string, tool: string, input: unknown): Promise<Used> => {
  const href = await ask(url, work, (client) =>
    client.Launch({
      target: { type: "session", prompt: `use ${tool} ${JSON.stringify(input)}` },
      ...{ item: null, workspace: null, place: "none", rule: null },
    }),
  )
  const id = href.split("/").at(-1) ?? ""
  const entries = async () => {
    const news = await ask(url, sessions, (client) =>
      client.WatchSession({ id }).pipe(Stream.take(2), Stream.runCollect),
    )
    return [...news].flatMap((one) => (one.type === "thread" ? one.entries : []))
  }
  const isOver = (one: ThreadEntry): one is Used => one.kind === "tool" && one.status !== "running"
  const used = (await until(entries, (all) => all.some(isOver))).find(isOver)
  return used ?? assert.fail("It used nothing.")
}

describe("what a session shows", () => {
  it("is a template with what it was given, and what it said then", () =>
    daive(async (url) => {
      await addNote(url, "first")
      const given = { template: "notes.one", inputs: { note: "@note/0" }, now: "It_is_new" }
      assert.deepStrictEqual(shownBy(await use(url, "daive.display", given)), {
        ...{ template: "notes.one", inputs: { note: "0" }, now: "It_is_new" },
      })
      const wrong = await use(url, "daive.display", { template: "notes.one" })
      assert.strictEqual(wrong.status, "failed")
      assert.isNull(shownBy(wrong))
    }))

  it("is what Claude draws, unless it is too much to keep", () =>
    daive(async (url) => {
      const content = { type: "number", value: 3 }
      assert.deepStrictEqual(
        shownBy(await use(url, "daive.draw", { title: "Notes", content }))?.inputs,
        { title: "Notes", content },
      )
      const long = { title: "Notes", content: { type: "text", text: "x".repeat(30_000) } }
      assert.strictEqual((await use(url, "daive.draw", long)).status, "failed")
    }))

  it("is found among those that show what it has in hand", () =>
    daive(async (url) => {
      const { output } = await use(url, "daive.templates", { reference: "note/0" })
      const found: ReadonlyArray<{ readonly id: string; readonly inputs: unknown }> =
        JSON.parse(output)
      assert.deepStrictEqual(
        found.map(({ id, inputs }) => ({ id, inputs })),
        [{ id: "notes.one", inputs: { note: "@note/0" } }],
      )
    }))

  it("is the run it starts, followed by itself", () =>
    daive(async (url) => {
      const used = await use(url, "daive.launch", { reference: "@task/count" })
      assert.strictEqual(shownBy(used)?.template, "automations.run")
      assert.match(String(shownBy(used)?.inputs.run), /^[0-9a-f]{8}$/)
    }))
})
