import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { work } from "../../shared/work.ts"
import { addNote, CONFIG } from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>) => withDaive(project.projectFolder, CONFIG, use)

const read = (url: string) => ask(url, work, (client) => client.ReadHome())
const on = async (url: string) => (await read(url)).templates.map(({ template }) => template)
const place = (url: string, template: string, inputs: Readonly<Record<string, string>> = {}) =>
  ask(url, work, (client) => client.PlaceOnHome({ template, inputs }))
const AT_FIRST = ["core.waiting", "core.quota", "automations.running"]

describe("the home page", () => {
  it("is useful before I touch it, and each template has its own room", () =>
    daive(async (url) => {
      const { templates, mine } = await read(url)
      assert.isFalse(mine)
      assert.sameMembers(
        templates.map(({ template }) => template),
        AT_FIRST,
      )
      const cells = templates.flatMap(({ x, y, w, h }) =>
        Array.from({ length: w * h }, (_, n) => `${x + (n % w)},${y + Math.floor(n / w)}`),
      )
      assert.strictEqual(new Set(cells).size, cells.length)
    }))

  it("is composed: added, given something else, moved, taken off, put back", () =>
    daive(async (url) => {
      await addNote(url, "first")
      await addNote(url, "second")
      const id = await place(url, "notes.one", { note: "@note/1" })
      const one = async () => (await read(url)).templates.find((other) => other.id === id)
      assert.deepStrictEqual((await one())?.inputs, { note: "1" })
      await ask(url, work, (client) => client.ChangeOnHome({ id, inputs: { note: "0" } }))
      assert.deepStrictEqual((await one())?.inputs, { note: "0" })
      await ask(url, work, (client) =>
        client.ArrangeHome({ places: [{ id, x: 0, y: 0, w: 12, h: 3 }] }),
      )
      assert.deepInclude(await one(), { x: 0, y: 0, w: 12, h: 3 })
      const first = await ask(url, work, (client) =>
        client.PlaceOnHome({ template: "core.text", inputs: {}, at: { x: 0, y: 0, w: 6, h: 3 } }),
      )
      const placed = (await read(url)).templates.find((other) => other.id === first)
      assert.deepInclude(placed, { x: 0, y: 0 })
      await ask(url, work, (client) => client.TakeOffHome({ id }))
      assert.isUndefined(await one())
      await ask(url, work, (client) => client.PutBackOnHome({ id }))
      assert.deepInclude(await one(), { inputs: { note: "0" }, w: 12 })
      await ask(url, work, (client) => client.ResetHome())
      assert.sameMembers(await on(url), AT_FIRST)
    }))

  it("refuses what it cannot show, and says why", () =>
    daive(async (url) => {
      const refused = (template: string) =>
        ask(url, work, (client) => Effect.flip(client.PlaceOnHome({ template, inputs: {} })))
      assert.include((await refused("notes.one")).message, `needs "note"`)
      assert.include((await refused("notes.gone")).message, "no template")
      assert.isFalse((await read(url)).mine)
    }))

  it("is as I left it when Daive starts again", async () => {
    await daive(async (url) => void (await place(url, "core.text")))
    await daive(async (url) => assert.include(await on(url), "core.text"))
  })
})
