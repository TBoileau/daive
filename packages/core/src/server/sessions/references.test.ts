import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { Stream } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { automations } from "../../shared/automations.ts"
import { core } from "../../shared/core.ts"
import { sessions, type ThreadEntry } from "../../shared/sessions.ts"
import { work } from "../../shared/work.ts"
import { addNote, CONFIG, runsOf, until } from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>) => withDaive(project.projectFolder, CONFIG, use)

const start = async (url: string) => {
  const href = await ask(url, work, (client) =>
    client.Launch({
      target: { type: "session", prompt: "Hello" },
      ...{ item: null, workspace: null, place: "none", rule: null },
    }),
  )
  const id = href.split("/").at(-1) ?? ""
  await settled(url, id)
  return id
}
const say = (url: string, id: string, text: string) =>
  ask(url, sessions, (client) => client.SendMessage({ id, text, images: [], page: null }))
const stateOf = async (url: string, id: string) =>
  (await ask(url, sessions, (client) => client.ListSessions())).find((one) => one.id === id)
const settled = (url: string, id: string) =>
  until(
    () => stateOf(url, id),
    (one) => one !== undefined && one.state !== "working",
  )
const thread = async (url: string, id: string): Promise<ReadonlyArray<ThreadEntry>> => {
  const news = await ask(url, sessions, (client) =>
    client.WatchSession({ id }).pipe(Stream.take(2), Stream.runCollect),
  )
  return [...news].flatMap((one) => (one.type === "thread" ? one.entries : []))
}
const toldIn = async (url: string, id: string) =>
  (await thread(url, id)).filter((entry) => entry.kind === "told")
const answer = async (url: string, id: string, type: "yes" | "always") => {
  const request = (await settled(url, id))?.requests[0]?.id ?? assert.fail("It asks nothing.")
  await ask(url, sessions, (client) => client.AnswerSession({ id, request, answer: { type } }))
  await until(
    () => stateOf(url, id),
    (one) => one?.state === "idle",
  )
}
const short = (id: string) => id.slice(0, 8)

/** As Claude asks for it: with the `@`, the message cites it too. */
const launch = (reference: string) => `use daive.launch {"reference":"${reference}"}`

describe("what I cite in a session", () => {
  it("starts without asking, once, and the session goes on when it ends", () =>
    daive(async (url) => {
      const id = await start(url)
      await say(url, id, launch("@task/count"))
      const [told] = await until(
        () => toldIn(url, id),
        (all) => all.length === 1,
      )
      const [run] = await runsOf(url)
      assert.deepInclude(run, { name: "Count", status: "done" })
      assert.strictEqual(run?.by.type, "session")
      assert.deepInclude(told, { ended: "done" })
      assert.deepInclude(told?.from, { type: "run", id: short(run?.id ?? ""), name: "Count" })
      assert.include(told?.text, '"total": 1')

      await settled(url, id)
      await say(url, id, launch("task/count"))
      assert.strictEqual((await settled(url, id))?.state, "asksPermission")
      assert.lengthOf(await runsOf(url), 1)
      await answer(url, id, "always")
      await until(
        () => runsOf(url),
        (runs) => runs.length === 2,
      )
      const allowed = await ask(url, automations, (client) => client.ListActions())
      const permissions = new Map(allowed.map((one) => [one.id, one.permission]))
      assert.strictEqual(permissions.get("launch.task/count"), "allow")
      assert.strictEqual(permissions.get("launch.task/slow"), "ask")
      assert.isFalse(permissions.has("launch.task/mine"))
    }))

  it("is not what Claude wrote in the choice I pick", () =>
    daive(async (url) => {
      const id = await start(url)
      const text = launch("@task/count")
      await ask(url, sessions, (client) =>
        client.SendMessage({ id, text, images: [], page: null, drawn: true }),
      )
      assert.strictEqual((await settled(url, id))?.state, "asksPermission")
      assert.isEmpty(await runsOf(url))
    }))

  it("starts nothing that I never allow", () =>
    daive(async (url) => {
      const id = await start(url)
      await ask(url, automations, (client) =>
        client.SetPermission({ actions: ["launch.task/count"], permission: "deny" }),
      )
      await say(url, id, launch("@task/count"))
      assert.strictEqual((await settled(url, id))?.state, "idle")
      assert.isEmpty(await runsOf(url))
    }))

  it("starts only what I let start: not what it became since", () =>
    daive(async (url) => {
      const id = await start(url)
      await say(url, id, launch("task/greedy"))
      assert.strictEqual((await settled(url, id))?.state, "asksPermission")
      await addNote(url, "Another")
      await answer(url, id, "yes")
      assert.isEmpty(await runsOf(url))
      await say(url, id, launch("@task/greedy"))
      await until(
        () => runsOf(url),
        (runs) => runs.length === 1,
      )
    }))

  it("is read, when it is a session, only once I cite it or let it", () =>
    daive(async (url) => {
      const [one, other] = [await start(url), await start(url)]
      const read = (at: string) => `use daive.read {"reference":"${at}session/${short(other)}"}`
      await say(url, one, read("@"))
      assert.strictEqual((await settled(url, one))?.state, "idle")
      await say(url, one, read(""))
      assert.strictEqual((await settled(url, one))?.state, "asksPermission")
      await answer(url, one, "yes")
      await ask(url, automations, (client) =>
        client.SetPermission({ actions: ["sessions.read"], permission: "deny" }),
      )
      await say(url, one, read("@"))
      assert.strictEqual((await settled(url, one))?.state, "idle")
      assert.include(JSON.stringify((await thread(url, one)).at(-1)), "could not be done")
    }))

  it("is not written to through Dave either, once I said never", () =>
    daive(async (url) => {
      const other = await start(url)
      const dave = await ask(url, sessions, (client) => client.OpenDave({ fresh: false }))
      await ask(url, core, (client) =>
        client.SaveSettings({ plugin: sessions.id, values: { dave: "allow" } }),
      )
      const given = JSON.stringify({ id: other, text: "Go_on", images: [], page: null })
      await say(url, dave, `use daive.sessions.SendMessage ${given}`)
      await settled(url, dave)
      assert.lengthOf(await toldIn(url, other), 1)
      await ask(url, automations, (client) =>
        client.SetPermission({ actions: ["sessions.tell"], permission: "deny" }),
      )
      await say(url, dave, `use daive.sessions.SendMessage ${given}`)
      await settled(url, dave)
      assert.lengthOf(await toldIn(url, other), 1)
    }))

  it("is written to, when it is a session, and sees who writes", () =>
    daive(async (url) => {
      const [one, other] = [await start(url), await start(url)]
      const tell = (at: string) =>
        `use daive.tell {"reference":"${at}session/${short(other)}","text":"Start @task/count"}`
      await say(url, one, tell("@"))
      await settled(url, one)
      const [told] = await toldIn(url, other)
      assert.deepInclude(told, { text: "Start @task/count", ended: null })
      assert.deepInclude(told?.from, { type: "session", id: short(one), name: "Hello" })

      await say(url, one, tell(""))
      assert.strictEqual((await settled(url, one))?.state, "asksPermission")
      await answer(url, one, "yes")
      assert.lengthOf(await toldIn(url, other), 2)
    }))

  it("does not go on without me past the limit", () =>
    daive(async (url) => {
      await ask(url, core, (client) =>
        client.SaveSettings({ plugin: sessions.id, values: { goesOn: 0 } }),
      )
      const id = await start(url)
      await say(url, id, launch("@task/count"))
      await until(
        () => stateOf(url, id),
        (one) => one?.waits.length === 2,
      )
      assert.isEmpty(await toldIn(url, id))
      await say(url, id, "What did it give?")
      assert.isEmpty((await settled(url, id))?.waits)
    }))

  it("waits for me once I stopped it, and is not opened by another", () =>
    daive(async (url) => {
      const [one, other] = [await start(url), await start(url)]
      const tell = `use daive.tell {"reference":"@session/${short(other)}","text":"Go on"}`
      await ask(url, sessions, (client) => client.InterruptSession({ id: other }))
      await say(url, one, tell)
      await settled(url, one)
      assert.isEmpty(await toldIn(url, other))
      await say(url, other, "Hello again")
      await settled(url, other)
      await say(url, one, `use daive.stop {"reference":"@session/${short(other)}"}`)
      await settled(url, one)
      await say(url, one, tell)
      await settled(url, one)
      assert.lengthOf(await toldIn(url, other), 1)
      await ask(url, sessions, (client) => client.CloseSession({ id: other }))
      await say(url, one, tell)
      await settled(url, one)
      assert.isFalse((await stateOf(url, other))?.open)
    }))

  it("starts nothing in plan mode without my yes", () =>
    daive(async (url) => {
      const id = await start(url)
      await ask(url, sessions, (client) => client.SetSessionMode({ id, mode: "plan" }))
      await say(url, id, launch("@task/count"))
      assert.strictEqual((await settled(url, id))?.state, "asksPermission")
      assert.isEmpty(await runsOf(url))
    }))

  it("learns that its run was cut when Daive stopped", async () => {
    let id = ""
    await daive(async (url) => {
      id = await start(url)
      await say(url, id, launch("@task/slow"))
      await until(
        () => runsOf(url),
        (runs) => runs.length === 1,
      )
      await settled(url, id)
    })
    await daive(async (url) => {
      assert.lengthOf((await stateOf(url, id))?.waits ?? [], 1)
    })
  })
})

it("gives what is at a path as I type it", () =>
  daive(async (url) => {
    await mkdir(join(project.projectFolder, "src/app"), { recursive: true })
    await writeFile(join(project.projectFolder, "src/api.ts"), "")
    await writeFile(join(project.projectFolder, ".hidden"), "")
    const id = await ask(url, sessions, (client) => client.OpenDave({ fresh: false }))
    const at = async (typed: string) =>
      (await ask(url, sessions, (client) => client.ListPaths({ id, typed }))).map(
        ({ path }) => path,
      )
    assert.deepEqual(await at("src/A"), ["src/app/", "src/api.ts"])
    assert.include(await at("s"), "src/")
    assert.notInclude(await at(""), ".hidden")
    assert.include(await at(".h"), ".hidden")
    assert.deepEqual(await at(".."), ["../"])
    assert.include(await at("src/../src/ap"), "src/../src/app/")
    assert.isEmpty(await at("nowhere/"))
  }))

it("names what was there once it is gone, and nothing that never was", () =>
  daive(async (url) => {
    const id = await start(url)
    const resolve = () =>
      ask(url, work, (client) =>
        client.ResolveReferences({
          references: [
            { prefix: "session", id: short(id) },
            { prefix: "session", id: "nothing" },
            { prefix: "src", id: "app.ts" },
          ],
        }),
      )
    const [there, ...rest] = await resolve()
    assert.isEmpty(rest)
    assert.deepInclude(there, { title: "Hello", state: "idle", available: true })
    await ask(url, sessions, (client) => client.RemoveSession({ id }))
    const [gone] = await resolve()
    assert.deepInclude(gone, { title: "Hello", state: null, available: false })
  }))
