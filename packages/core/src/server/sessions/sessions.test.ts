import { Effect, Fiber, Stream } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { automations } from "../../shared/automations.ts"
import { core } from "../../shared/core.ts"
import { type SessionAnswer, sessions, type ThreadEntry } from "../../shared/sessions.ts"
import { work } from "../../shared/work.ts"
import { CONFIG, notesOf, runsOf, until } from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>) => withDaive(project.projectFolder, CONFIG, use)

const start = async (url: string, prompt: string | null, item: string | null = null) => {
  const href = await ask(url, work, (client) =>
    client.Launch({
      target: { type: "session", prompt },
      item: item === null ? null : { store: "notes.notes", id: item },
      ...{ workspace: null, place: "none", rule: null },
    }),
  )
  return href.split("/").at(-1) ?? ""
}
const say = (url: string, id: string, text: string) =>
  ask(url, sessions, (client) => client.SendMessage({ id, text, images: [], page: null }))
const read = async (url: string, id: string) => {
  const found = (await ask(url, sessions, (client) => client.ListSessions())).find(
    (one) => one.id === id,
  )
  return found ?? assert.fail("It is not kept.")
}
const settled = (url: string, id: string) =>
  until(
    () => read(url, id),
    ({ state }) => state !== "working",
  )
/** All that was said, as a page that opens it reads it. */
const thread = async (url: string, id: string): Promise<ReadonlyArray<ThreadEntry>> => {
  const news = await ask(url, sessions, (client) =>
    client.WatchSession({ id }).pipe(Stream.take(2), Stream.runCollect),
  )
  return [...news].flatMap((one) => (one.type === "thread" ? one.entries : []))
}
const allow = (url: string, action: string, permission: "allow" | "deny") =>
  ask(url, automations, (client) => client.SetPermission({ actions: [action], permission }))
const answer = async (url: string, id: string, said: SessionAnswer) => {
  const [request] = (await settled(url, id)).requests
  await ask(url, sessions, (client) =>
    client.AnswerSession({ id, request: request?.id ?? "", answer: said }),
  )
}
const texts = (entries: ReadonlyArray<ThreadEntry>) =>
  entries.flatMap((entry) =>
    entry.kind === "me" || entry.kind === "claude" ? [`${entry.kind}: ${entry.text}`] : [],
  )

/** What the last tool it used gave. */
const gave = (entries: ReadonlyArray<ThreadEntry>) =>
  entries.flatMap((entry) => (entry.kind === "tool" ? [entry.output] : [])).at(-1)

describe("a session", () => {
  it("is talked to, and read again by another page", () =>
    daive(async (url) => {
      const id = await start(url, "Hello there")
      const { title, state } = await settled(url, id)
      assert.deepStrictEqual({ title, state }, { title: "Hello there", state: "idle" })
      const [mine, its] = texts(await thread(url, id))
      assert.strictEqual(mine, "me: Hello there")
      assert.include(its, "I heard “Hello there”")
    }))

  it("tells who follows it what is said, once each", () =>
    daive(async (url) => {
      const id = await start(url, null)
      const seen = new Map<string, ThreadEntry>()
      await ask(url, sessions, (client) =>
        Effect.gen(function* () {
          const following = yield* client.WatchSession({ id }).pipe(
            Stream.tap((news) =>
              Effect.sync(() => {
                if (news.type === "entry") seen.set(news.entry.id, news.entry)
              }),
            ),
            Stream.takeUntil(
              (news) =>
                news.type === "session" && news.session.state === "idle" && news.session.begun,
            ),
            Stream.runDrain,
            Effect.forkChild,
          )
          yield* Effect.sleep("100 millis")
          yield* client.SendMessage({ id, text: "Hi", images: [], page: null })
          yield* Fiber.join(following)
        }),
      )
      assert.lengthOf([...seen.values()], 2)
      assert.deepStrictEqual([...seen.values()], await thread(url, id))
    }))

  it("waits for my yes, which the home page shows", () =>
    daive(async (url) => {
      const id = await start(url, "run ls")
      const asking = await settled(url, id)
      assert.strictEqual(asking.state, "asksPermission")
      const waiting = await ask(url, core, (client) => client.ListWaiting())
      assert.deepInclude(waiting.find(({ plugin }) => plugin === "sessions")?.items[0], {
        title: "run ls",
        href: `/sessions/${id}`,
      })
      await answer(url, id, { type: "always" })
      await until(
        () => settled(url, id),
        ({ state }) => state === "idle",
      )
      const rules = await ask(url, automations, (client) => client.ListToolRules())
      assert.deepStrictEqual(rules.allow, ["Bash(ls:*)"])
      const tool = (await thread(url, id)).find(({ kind }) => kind === "tool")
      assert.deepInclude(tool, { tool: "Bash", status: "done", target: "ls" })
      await say(url, id, "run ls")
      assert.strictEqual((await settled(url, id)).state, "idle")
    }))

  it("asks questions, and shows its plan", () =>
    daive(async (url) => {
      const id = await start(url, "ask me")
      assert.strictEqual((await settled(url, id)).state, "asksQuestion")
      await answer(url, id, {
        type: "answers",
        answers: { "What do I look at first?": "The tests" },
      })
      await until(
        () => read(url, id),
        ({ state }) => state === "idle",
      )
      assert.include(texts(await thread(url, id)).at(-1), "The tests")
      await say(url, id, "plan it")
      assert.strictEqual((await settled(url, id)).state, "asksPlan")
      await answer(url, id, { type: "no", words: "Shorter" })
    }))

  it("uses the actions of the plugins with my permissions, and runs what is a tool", () =>
    daive(async (url) => {
      const id = await start(url, 'use notes.add {"note":"From Claude"}')
      assert.deepInclude((await settled(url, id)).requests[0], {
        about: { literal: "Write “From Claude”" },
      })
      await answer(url, id, { type: "no", words: "Not now" })
      await until(
        () => read(url, id),
        ({ state }) => state === "idle",
      )
      assert.deepStrictEqual(await notesOf(url), ["Hello"])

      await say(url, id, "use tool.count_notes")
      // Its own file says that it only reads.
      await answer(url, id, { type: "yes" })
      await settled(url, id)
      assert.include(gave(await thread(url, id)), '"total":1')
      const [run] = await runsOf(url)
      assert.deepInclude(run, { name: "Count", status: "done" })
      assert.strictEqual(run?.by.type, "session")
    }))

  it("asks before it changes something while it plans, whatever I allow", () =>
    daive(async (url) => {
      await allow(url, "notes.add", "allow")
      const id = await start(url, null)
      await ask(url, sessions, (client) => client.SetSessionMode({ id, mode: "plan" }))
      await say(url, id, 'use notes.add {"note":"While planning"}')
      assert.strictEqual((await settled(url, id)).state, "asksPermission")
      assert.deepStrictEqual(await notesOf(url), ["Hello"])
    }))

  it("stops, sleeps and is forgotten when I say so", () =>
    daive(async (url) => {
      const id = await start(url, "run ls", "0")
      const asking = await settled(url, id)
      assert.strictEqual(asking.item?.title, "Hello")
      assert.strictEqual(asking.title, "Hello")
      await ask(url, sessions, (client) => client.InterruptSession({ id }))
      const stopped = await until(
        () => read(url, id),
        ({ state }) => state === "idle",
      )
      assert.isEmpty(stopped.requests)
      await ask(url, sessions, (client) => client.CloseSession({ id }))
      assert.deepInclude(await read(url, id), { state: "asleep", open: false })
      assert.include(texts(await thread(url, id))[0], "run ls")
      await say(url, id, "Hi again")
      assert.isTrue((await settled(url, id)).open)
      assert.lengthOf(
        texts(await thread(url, id)).filter((text) => text.startsWith("me")),
        2,
      )
      await ask(url, sessions, (client) => client.RemoveSession({ id }))
      assert.isEmpty(await ask(url, sessions, (client) => client.ListSessions()))
    }))
})

describe("Dave", () => {
  const openDave = (url: string, fresh = false) =>
    ask(url, sessions, (client) => client.OpenDave({ fresh }))

  it("is the same until I want a new one", () =>
    daive(async (url) => {
      const dave = await openDave(url)
      assert.strictEqual(await openDave(url), dave)
      assert.notStrictEqual(await openDave(url, true), dave)
    }))

  it("does nothing I never allow, nor what only I may start", () =>
    daive(async (url) => {
      await allow(url, "notes.add", "deny")
      await ask(url, core, (client) =>
        client.SaveSettings({ plugin: sessions.id, values: { dave: "allow" } }),
      )
      const id = await openDave(url)
      await say(url, id, 'use daive.notes.AddNote {"note":"No"}')
      assert.strictEqual((await settled(url, id)).state, "idle")
      assert.deepStrictEqual(await notesOf(url), ["Hello"])

      await allow(url, "notes.list", "deny")
      for (const asked of [
        'ListItems {"store":"notes.notes","conditions":[],"most":9}',
        'SearchReferences {"prefix":"note","typed":""}',
        'ReadReference {"prefix":"view","id":"notes.all"}',
      ]) {
        await say(url, id, `use daive.work.${asked}`)
        await settled(url, id)
        assert.include(texts(await thread(url, id)).at(-1), "could not be done", asked)
      }

      const launch = async (task: string) => {
        const target = { type: "runnable", kind: "task", id: task, inputs: {} }
        const asked = { target, item: null, workspace: null, place: "none", rule: null }
        await say(url, id, `use daive.work.Launch ${JSON.stringify(asked)}`)
        await settled(url, id)
      }
      await launch("mine")
      assert.isEmpty(await runsOf(url))
      await allow(url, "tool.count_notes", "deny")
      await launch("count")
      assert.isEmpty(await runsOf(url))
      await allow(url, "tool.count_notes", "allow")
      await launch("count")
      assert.strictEqual((await runsOf(url))[0]?.by.type, "session")
    }))

  it("does what I can do in the interface, and asks before it changes something", () =>
    daive(async (url) => {
      const id = await openDave(url)
      await say(url, id, "use daive.work.ListWorkspaces")
      assert.strictEqual((await settled(url, id)).state, "idle")
      assert.include(gave(await thread(url, id)), project.projectFolder.split("/").at(-1))

      await say(url, id, 'use daive.notes.AddNote {"note":"By Dave"}')
      const asking = await settled(url, id)
      assert.strictEqual(asking.state, "asksPermission")
      const [request] = asking.requests
      assert.deepInclude(request, { about: { literal: "Write “By Dave”" } })
      await answer(url, id, { type: "always" })
      await until(
        () => read(url, id),
        ({ state }) => state === "idle",
      )
      await say(url, id, 'use daive.notes.AddNote {"note":"Again"}')
      assert.strictEqual((await settled(url, id)).state, "idle")
      assert.deepStrictEqual(await notesOf(url), ["Hello", "By Dave", "Again"])
    }))

  it("cannot do what is mine alone", () =>
    daive(async (url) => {
      const id = await openDave(url)
      for (const request of [
        "automations.TurnHookOn",
        "automations.SetPermission",
        "core.SaveSecret",
        "core.SaveSettings",
        "sessions.AnswerSession",
      ]) {
        await say(url, id, `use daive.${request}`)
        await settled(url, id)
        assert.include(texts(await thread(url, id)).at(-1), "could not be done", request)
      }
    }))

  it("another session has none of its tools", () =>
    daive(async (url) => {
      const id = await start(url, "use daive.work.ListWorkspaces")
      await settled(url, id)
      assert.include(texts(await thread(url, id)).at(-1), "could not be done")
    }))
})
