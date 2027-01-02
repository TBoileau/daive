import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { data } from "../../shared/data.ts"
import { work } from "../../shared/work.ts"
import { addNote, CONFIG, hookOn, lastRun, launch } from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())

const search = (url: string, prefix: string, typed = "") =>
  ask(url, work, (client) => client.SearchReferences({ prefix, typed }))
const read = (url: string, prefix: string, id: string) =>
  ask(url, work, (client) => client.ReadReference({ prefix, id }))
const kinds = (url: string) =>
  ask(url, work, (client) =>
    Effect.map(client.ListReferenceKinds(), (all) => all.map(({ prefix }) => prefix)),
  )

describe("what can be cited", () => {
  it("is what the core has, then the stores and what runs of each plugin", () =>
    withDaive(project.projectFolder, CONFIG, async (url) => {
      assert.deepEqual(await kinds(url), [
        ...["session", "run", "workspace", "space", "hook", "event", "variable", "schema", "view"],
        ...["note", "task"],
      ])
      await addNote(url, "The cart is slow")
      const [note] = await search(url, "note", "cart")
      assert.deepInclude(note, { prefix: "note", id: "1", href: "/notes/1" })
      assert.strictEqual(await read(url, "note", "1"), "The note says: The cart is slow")
      assert.include(await read(url, "task", "count"), 'task "count": Count')
    }))

  it("has what the core keeps, each to be read", () =>
    withDaive(project.projectFolder, CONFIG, async (url) => {
      await launch(url, "count")
      await lastRun(url, "over")
      await hookOn(url)
      await ask(url, data, (client) =>
        client.SaveVariable({
          ...{ name: "team", was: null, type: { kind: "text" }, help: "Whose work it is" },
          value: "ENG",
        }),
      )
      const [run] = await search(url, "run")
      assert.deepInclude(run, { title: "Count", state: "done" })
      assert.include(await read(url, "run", run?.id ?? ""), '"total": 1')
      assert.include(await read(url, "hook", "answer-notes"), '"event": "notes.added"')
      assert.include(await read(url, "variable", "team"), '"value": "ENG"')
      assert.include(await read(url, "event", "notes.added"), '"store": "notes.notes"')
      assert.include(await read(url, "view", "notes.all"), "> 0: Hello")
    }))

  it("says why when there is no such thing", () =>
    withDaive(project.projectFolder, CONFIG, async (url) => {
      const failed = (asked: Promise<unknown>) =>
        asked.then(
          () => assert.fail("It was read"),
          (error: unknown) => String(error),
        )
      assert.include(await failed(read(url, "note", "9")), "9")
      assert.include(await failed(search(url, "ghost")), "@ghost/")
    }))
})
