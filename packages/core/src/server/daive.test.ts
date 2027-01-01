import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import { request } from "node:http"
import { basename, join } from "node:path"
import { NodeWS } from "@effect/platform-node"
import { Effect, Redacted, Stream } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { automations } from "../shared/automations.ts"
import { core } from "../shared/core.ts"
import { notes } from "../testing/notes/plugin.ts"
import { ask, makeProject, NOTES, withDaive as start } from "../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())

const withDaive = (config: string | null, use: (url: string) => Promise<void>) =>
  start(project.projectFolder, config, use)

const listPlugins = (url: string) => ask(url, core, (client) => client.ListPlugins())

const statusOf = (url: string, path: string, headers: Record<string, string>, method = "GET") =>
  new Promise<number | undefined>((resolve, reject) => {
    request(new URL(path, url), { method, headers }, (response) => {
      response.resume()
      resolve(response.statusCode)
    })
      .on("error", reject)
      .end()
  })

describe("startDaive", () => {
  it("serves the page, its script and its styles, to this computer only", () =>
    withDaive(null, async (url) => {
      assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/)
      assert.include(await (await fetch(url)).text(), '<div id="root">')
      assert.strictEqual((await fetch(`${url}main.tsx`)).status, 200)
      // A class only the kit uses, and one only the home page does.
      const styles = await (
        await fetch(`${url}index.css`, { headers: { accept: "text/css" } })
      ).text()
      assert.include(styles, ".bg-canvas")
      assert.include(styles, ".text-display-sm")
      assert.deepStrictEqual(await listPlugins(url), {
        project: basename(project.projectFolder),
        plugins: [],
        configProblem: null,
      })
    }))

  it("has the lists read from the files of any plugin asked again", async () => {
    const hooks = join(project.projectFolder, "daive/hooks")
    await mkdir(hooks, { recursive: true })
    await withDaive(null, async (url) => {
      const told = ask(url, core, (client) =>
        client.WatchChanges().pipe(
          Stream.takeUntil((plugin) => plugin === "work"),
          Stream.runCollect,
          Effect.timeout("10 seconds"),
        ),
      )
      // Written again until it listens.
      const writing = setInterval(
        () => void writeFile(join(hooks, "one.json"), `${Date.now()}`),
        300,
      )
      assert.include(await told.finally(() => clearInterval(writing)), "work")
    })
  })

  it("runs a plugin of the config: what it answers, its page, its styles, its files", () =>
    withDaive(
      `import notes from ${NOTES}\nexport default { plugins: [notes({ greeting: "Hello" })] }`,
      async (url) => {
        const { plugins } = await listPlugins(url)
        assert.deepStrictEqual(
          plugins.map(({ id, problem }) => ({ id, problem })),
          [{ id: "notes", problem: null }],
        )
        const list = await ask(url, notes, (client) =>
          client.AddNote({ note: "again" }).pipe(Effect.andThen(client.ListNotes())),
        )
        assert.deepStrictEqual(list, ["Hello", "again"])
        const state = join(project.projectFolder, ".daive")
        assert.deepStrictEqual(
          JSON.parse(await readFile(join(state, "notes/notes.json"), "utf8")),
          list,
        )
        assert.strictEqual(await readFile(join(state, ".gitignore"), "utf8"), "*\n")

        assert.include(
          await (await fetch(`${url}@id/__x00__virtual:daive/plugins`)).text(),
          "web.tsx",
        )
        const styles = await fetch(`${url}index.css`, { headers: { accept: "text/css" } })
        assert.include(await styles.text(), "13px")
      },
    ))

  it("keeps what I choose, and lets the config fix a setting", async () => {
    const config = `import notes from ${NOTES}
      export default { plugins: [notes({ greeting: "Hi", settings: { loud: true } })] }`
    await withDaive(config, async (url) => {
      await ask(url, core, (client) =>
        client.SaveSettings({ plugin: "notes", values: { most: 20 } }),
      )
      const refused = (values: Record<string, number | boolean>) =>
        ask(url, core, (client) => Effect.flip(client.SaveSettings({ plugin: "notes", values })))
      assert.include(String(await refused({ most: 51 })), "cannot be 51")
      assert.include(String(await refused({ loud: false })), 'fixes "loud"')
      await ask(url, core, (client) =>
        client.SaveSettings({ plugin: "core", values: { theme: "dark" } }),
      )
    })
    await withDaive(config, async (url) => {
      const notes = await ask(url, core, (client) => client.ReadSettings({ plugin: "notes" }))
      assert.deepStrictEqual(notes.values, { loud: true, most: 20, tags: [] })
      assert.deepStrictEqual(notes.fixed, ["loud"])
      const mine = await ask(url, core, (client) => client.ReadSettings({ plugin: "core" }))
      assert.deepStrictEqual(mine.values, { theme: "dark", home: "/home" })
      const quotas = await ask(url, core, (client) => client.ReadQuotas())
      assert.deepStrictEqual(
        quotas.windows.map(({ used }) => used),
        [38, 62],
      )
    })
  })

  it("keeps a secret out of the project, and never gives it back", async () => {
    const config = `import notes from ${NOTES}\nexport default { plugins: [notes({ greeting: "Hi" })] }`
    await withDaive(config, async (url) => {
      const read = () => ask(url, core, (client) => client.ReadSettings({ plugin: "notes" }))
      const keep = (name: string, value: string | null) =>
        ask(url, core, (client) =>
          client.SaveSecret({
            ...{ plugin: "notes", name },
            value: value === null ? null : Redacted.make(value),
          }),
        )
      assert.deepStrictEqual((await read()).secrets, [])
      await keep("key", "s3cret")
      const after = await read()
      assert.deepStrictEqual(after.secrets, ["key"])
      assert.notInclude(JSON.stringify(after), "s3cret")
      const inProject = await readdir(project.projectFolder, { recursive: true })
      for (const file of inProject.filter(
        (one) => one.startsWith(".daive") && one.endsWith("json"),
      )) {
        assert.notInclude(await readFile(join(project.projectFolder, file), "utf8"), "s3cret")
      }

      const refused = await ask(url, core, (client) =>
        Effect.flip(client.SaveSettings({ plugin: "notes", values: { key: "s3cret" } })),
      )
      assert.include(String(refused), "is a secret")
      assert.notInclude(String(refused), "s3cret")
      await keep("key", null)
      assert.deepStrictEqual((await read()).secrets, [])
    })
  })

  it("keeps a list whose every item is as it must be", async () => {
    const config = `import notes from ${NOTES}\nexport default { plugins: [notes({ greeting: "Hi" })] }`
    await withDaive(config, async (url) => {
      const save = (tags: ReadonlyArray<string>) =>
        ask(url, core, (client) => client.SaveSettings({ plugin: "notes", values: { tags } }))
      await save(["one", "two"])
      let refused = false
      await save(["one", "Two!"]).catch(() => {
        refused = true
      })
      assert.isTrue(refused)
      const { values } = await ask(url, core, (client) => client.ReadSettings({ plugin: "notes" }))
      assert.deepStrictEqual(values.tags, ["one", "two"])
    })
  })

  it("turns a plugin off and on again at once, and remembers it", async () => {
    const config = `import notes from ${NOTES}\nexport default { plugins: [notes({ greeting: "Hi" })] }`
    const state = async (url: string) => {
      const [listed] = (await listPlugins(url)).plugins
      const pages = await (await fetch(`${url}@id/__x00__virtual:daive/plugins`)).text()
      const offered = await ask(url, automations, (client) => client.ListActions())
      const events = await ask(url, automations, (client) => client.ListEvents())
      return {
        on: listed?.on,
        answers: (await statusOf(url, "/api/rpc/notes", { host: new URL(url).host })) !== 404,
        pages: pages.includes("runs: true"),
        // The core has its own, which stay.
        actions: offered.filter(({ id }) => !/^(automations|sessions)\./.test(id)).length,
        events: events.types.length,
      }
    }
    const turn = (url: string, on: boolean) =>
      ask(url, core, (client) => client.TurnPlugin({ plugin: "notes", on }))
    const running = { on: true, answers: true, pages: true, actions: 8, events: 1 }
    const stopped = { on: false, answers: false, pages: false, actions: 0, events: 0 }
    await withDaive(config, async (url) => {
      assert.deepStrictEqual(await state(url), running)
      await ask(url, notes, (client) => client.AddNote({ note: "kept" }))
      await turn(url, false)
      assert.deepStrictEqual(await state(url), stopped)
    })
    await withDaive(config, async (url) => {
      assert.deepStrictEqual(await state(url), stopped)
      await turn(url, true)
      assert.deepStrictEqual(await state(url), running)
      assert.deepStrictEqual(await ask(url, notes, (client) => client.ListNotes()), ["Hi", "kept"])
      const unknown = await ask(url, core, (client) =>
        Effect.flip(client.TurnPlugin({ plugin: "nobody", on: true })),
      )
      assert.include(String(unknown), 'no plugin "nobody"')
    })
  })

  it("reads and changes Claude Code's settings, and gives no secret to the page", () =>
    withDaive(null, async (url) => {
      const folder = join(project.projectFolder, "claude")
      await mkdir(folder)
      await writeFile(join(folder, "settings.json"), '{ "env": { "A_TOKEN": "s3cret" } }')
      const read = () => ask(url, core, (client) => client.ReadClaudeSettings())
      const { path, state } = await read()
      assert.strictEqual(path, join(folder, "settings.json"))
      assert.notInclude(JSON.stringify(state), "s3cret")
      await ask(url, core, (client) =>
        client.SaveClaudeSettings({
          on: state._tag === "Present" ? state.document : {},
          change: { _tag: "Patch", patch: { model: "opus" } },
          secrets: { B_TOKEN: Redacted.make("new") },
        }),
      )
      assert.deepStrictEqual(JSON.parse(await readFile(path, "utf8")), {
        env: { A_TOKEN: "s3cret", B_TOKEN: "new" },
        model: "opus",
      })
    }))

  it("says why a plugin does not run, and runs the others", () =>
    withDaive(
      `import notes from ${NOTES}
      const broken = { id: "broken", name: { literal: "Broken" }, description: { literal: "" } }
      export default { plugins: [
        { plugin: broken, options: {}, server: () => import("./nowhere.ts") },
        notes({ greeting: 3 }),
        notes({ greeting: "Hello" }),
      ] }`,
      async (url) => {
        const { plugins } = await listPlugins(url)
        const [broken, mistold, twice] = plugins.map(({ problem }) => JSON.stringify(problem))
        assert.include(broken, "nowhere.ts")
        assert.include(mistold, "greeting")
        assert.include(twice, "listed twice")
      },
    ))

  it("still opens when the config cannot be read, and says why", () =>
    withDaive("export default { plugins: [", async (url) => {
      const { configProblem, plugins } = await listPlugins(url)
      assert.include(JSON.stringify(configProblem), "daive.config.ts: ")
      assert.deepStrictEqual(plugins, [])
    }))

  it("answers no other page than its own", () =>
    withDaive(null, async (url) => {
      const own = { host: new URL(url).host }
      const at = (headers: Record<string, string>) => statusOf(url, "/api/rpc/nobody", headers)
      assert.strictEqual(await at(own), 404)
      assert.strictEqual(await at({ host: "evil.example" }), 403)
      assert.strictEqual(await at({ ...own, origin: "https://evil.example" }), 403)
      assert.strictEqual(await at({ ...own, origin: "http://localhost:1" }), 403)
      assert.strictEqual(await at({ ...own, "sec-fetch-site": "cross-site" }), 403)
      assert.strictEqual(await statusOf(url, "/api/rpc/core", own, "POST"), 403)
    }))

  it("opens a WebSocket for its own page alone", () =>
    withDaive(null, async (url) => {
      const open = (origin: string | null) =>
        new Promise<string>((resolve) => {
          const socket = new NodeWS.WebSocket(`${url.replace("http", "ws")}api/rpc/core`, {
            headers: origin === null ? {} : { origin },
          })
          socket.once("open", () => {
            socket.close()
            resolve("open")
          })
          socket.once("error", ({ message }) => resolve(message))
        })
      assert.strictEqual(await open(url.slice(0, -1)), "open")
      assert.include(await open("https://evil.example"), "403")
      assert.include(await open(null), "403")
    }))
})
