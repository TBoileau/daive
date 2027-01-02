import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { spaces } from "../../shared/spaces.ts"
import { work } from "../../shared/work.ts"
import { addNote, CONFIG, notesOf } from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>) => withDaive(project.projectFolder, CONFIG, use)

const STORE = "notes.notes"
const about = (value: string) => [{ field: "about", operator: "is" as const, values: [value] }]

describe("what a template of mine is made of", () => {
  it("reads several stores at once, and what is tied to what it found", () =>
    daive(async (url) => {
      const notes = ["alpha: one", "alpha: two", "fix https://notes.test/2", "beta: three"]
      for (const note of notes) await addNote(url, note)
      const found = await ask(url, work, (client) =>
        client.GatherItems({
          reads: [
            { name: "alpha", store: STORE, conditions: about("alpha"), most: 1 },
            // Of all that was found, and not of what is given alone.
            { name: "tied", store: STORE, tiedTo: "alpha", most: 10 },
            { name: "one", store: STORE, id: "4", most: 10 },
            { name: "none", store: STORE, id: "", most: 10 },
          ],
        }),
      )
      const ids = Object.fromEntries(
        Object.entries(found).map(([name, { items, total }]) => [
          name,
          [total, ...items.map(({ id }) => id)],
        ]),
      )
      assert.deepStrictEqual(ids, { alpha: [2, "1"], tied: [1, "3"], one: [1, "4"], none: [0] })
      const reads = [{ name: "a", store: STORE, tiedTo: "b", most: 1 }]
      const refused = await ask(url, work, (client) => Effect.flip(client.GatherItems({ reads })))
      assert.include(String(refused.message), "not read before it")
    }))

  it("says what an action would do before it does it, and refuses what it cannot take", () =>
    daive(async (url) => {
      const action = { id: "notes.add", input: { note: "from a button" } }
      const said = await ask(url, work, (client) => client.SayAction(action))
      assert.deepStrictEqual(said.about, { literal: "Write “from a button”" })
      const before = await notesOf(url)
      await ask(url, work, (client) => client.DoAction(action))
      assert.deepStrictEqual(await notesOf(url), [...before, "from a button"])
      for (const wrong of [
        { id: "notes.add", input: { note: 1 } },
        { id: "notes.list", input: {} },
        { id: "notes.gone", input: {} },
      ]) {
        await ask(url, work, (client) => Effect.flip(client.DoAction(wrong)))
      }
      assert.lengthOf(await notesOf(url), before.length + 1)
    }))

  it("knows what each space gives, but those I am done with", () =>
    daive(async (url) => {
      await addNote(url, "alpha: one")
      const id = await ask(url, spaces, (client) =>
        client.SaveSpace({
          ...{ id: null, was: null },
          space: {
            ...{ name: "Alpha", icon: "rocket", color: null, count: { type: "progress" } },
            ...{ subjects: [{ kind: "notes.about", id: "about=alpha" }], views: [] },
            menu: ["home", "orchestrator"],
          },
        }),
      )
      const given = () => ask(url, work, (client) => client.ListGiven())
      assert.deepStrictEqual(await given(), [
        {
          ...{ id, name: "Alpha", icon: "rocket", answers: {} },
          about: [{ store: STORE, conditions: about("alpha") }],
        },
      ])
      await ask(url, spaces, (client) => client.ArchiveSpace({ id }))
      assert.deepStrictEqual(await given(), [])
    }))
})
