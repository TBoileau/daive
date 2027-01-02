import { Effect, Stream } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { core } from "../../shared/core.ts"
import { work } from "../../shared/work.ts"
import { addNote, CONFIG } from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>) => withDaive(project.projectFolder, CONFIG, use)

const catalog = async (url: string) =>
  (await ask(url, work, (client) => client.ListTemplates())).map(({ id }) => id)
const check = (url: string, template: string, inputs: Readonly<Record<string, string | number>>) =>
  ask(url, work, (client) => Effect.result(client.CheckTemplate({ template, inputs }))).then(
    (result) => (result._tag === "Success" ? result.success : result.failure.message),
  )

describe("the catalog of templates", () => {
  it("has those a plugin declares, and those of its store and of what runs with nothing declared", () =>
    daive(async (url) => {
      const found = await catalog(url)
      for (const id of ["notes.one", "notes.notes.list", "notes.notes.number", "task.progress"]) {
        assert.include(found, id)
      }
      await ask(url, core, (client) => client.TurnPlugin({ plugin: "notes", on: false }))
      assert.isEmpty((await catalog(url)).filter((id) => /^(notes|task)\./.test(id)))
    }))

  it("is asked again by every page once a plugin comes or goes", () =>
    daive(async (url) => {
      const told = ask(url, core, (client) =>
        client.WatchChanges().pipe(
          Stream.takeUntil((plugin) => plugin === "work"),
          Stream.runCollect,
          Effect.timeout("10 seconds"),
        ),
      )
      let on = true
      let turned: Promise<unknown> = Promise.resolve()
      // Again until it listens.
      const turning = setInterval(() => {
        on = !on
        const next = { plugin: "notes", on }
        turned = turned.then(() => ask(url, core, (client) => client.TurnPlugin(next)))
      }, 200)
      assert.include(await told.finally(() => clearInterval(turning)), "work")
      // Nothing is asked any more when it stops.
      await turned
    }))

  it("says what a template cannot be shown with, and gives the ids that do not change", () =>
    daive(async (url) => {
      await addNote(url, "second")
      assert.deepStrictEqual(await check(url, "notes.one", { note: "@note/1" }), { note: "1" })
      assert.include(await check(url, "notes.one", { note: "7" }), "Nothing here is called")
      assert.include(await check(url, "notes.one", {}), `needs "note"`)
      assert.include(await check(url, "notes.gone", {}), "no template")
      assert.deepStrictEqual(await check(url, "notes.notes.list", { view: "notes.all" }), {
        ...{ view: "notes.all", most: 20 },
      })
      assert.include(await check(url, "notes.notes.list", { view: "other" }), "is no view")
      assert.include(await check(url, "notes.notes.list", { veiw: "x" }), "It takes: view, most")
      assert.deepStrictEqual(await check(url, "task.progress", { runnable: "count" }), {
        ...{ runnable: "count", most: 5 },
      })
    }))

  it("shows one in the place of another, until I bring the first back", () =>
    daive(async (url) => {
      const replace = (template: string, by: string) =>
        ask(url, work, (client) => Effect.result(client.ReplaceTemplate({ template, by })))
      const shownFor = async (template: string) =>
        (await ask(url, work, (client) => client.ListTemplates())).find(({ id }) => id === template)
          ?.replacedBy
      await replace("notes.notes.list", "notes.notes.table")
      assert.strictEqual(await shownFor("notes.notes.list"), "notes.notes.table")
      await replace("notes.notes.list", "notes.notes.list")
      assert.isNull(await shownFor("notes.notes.list"))
      // Both ways, the last one says which is shown.
      await replace("notes.notes.list", "notes.notes.table")
      await replace("notes.notes.table", "notes.notes.list")
      assert.isNull(await shownFor("notes.notes.list"))
      assert.strictEqual(await shownFor("notes.notes.table"), "notes.notes.list")
      // It would ask for a run, which a list of notes does not have.
      assert.strictEqual((await replace("notes.notes.list", "automations.run"))._tag, "Failure")
      assert.strictEqual((await replace("notes.notes.list", "notes.gone"))._tag, "Failure")
    }))
})
