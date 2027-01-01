import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { request } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { NodeServices } from "@effect/platform-node"
import { Effect, Exit, Layer, Scope } from "effect"
import { FetchHttpClient } from "effect/http"
import { RpcClient, type RpcClientError, RpcSerialization } from "effect/rpc"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { core } from "../shared/core.ts"
import { FakeClaude } from "../testing/FakeClaude.ts"
import { notes } from "../testing/notes/plugin.ts"
import { startDaive } from "./daive.ts"

const NOTES = JSON.stringify(new URL("../testing/notes/index.ts", import.meta.url).href)

let projectFolder: string
beforeEach(async () => {
  projectFolder = await mkdtemp(join(tmpdir(), "daive-"))
})
afterEach(() => rm(projectFolder, { recursive: true, force: true }))

/** Starts Daive on the project, whose config is `config`, for the time of `use`. */
const withDaive = async (config: string | null, use: (url: string) => Promise<void>) => {
  if (config !== null) await writeFile(join(projectFolder, "daive.config.ts"), config)
  const homeFolder = join(projectFolder, "home")
  const scope = Scope.makeUnsafe()
  try {
    const server = await startDaive({
      projectFolder,
      homeFolder,
      port: 0,
      claude: FakeClaude,
    }).pipe(Scope.provide(scope), Effect.provide(NodeServices.layer), Effect.runPromise)
    assert.deepStrictEqual(server.resolvedUrls?.network, [])
    await use(server.resolvedUrls?.local[0] ?? "")
  } finally {
    await Effect.runPromise(Scope.close(scope, Exit.void))
  }
}

/** Asks what a plugin answers, as its page does. */
const ask = (url: string, id: string) =>
  Layer.provide(RpcClient.layerProtocolHttp({ url: `${url}api/rpc/${id}` }), [
    FetchHttpClient.layer.pipe(
      Layer.provideMerge(
        Layer.succeed(FetchHttpClient.RequestInit, { headers: { origin: url.slice(0, -1) } }),
      ),
    ),
    RpcSerialization.layerNdjson,
  ])

/** Calls the core of the Daive at `url`. */
const call = <A, E>(
  url: string,
  use: (
    client: RpcClient.FromGroup<typeof core.rpcs, RpcClientError.RpcClientError>,
  ) => Effect.Effect<A, E>,
) =>
  RpcClient.make(core.rpcs).pipe(
    Effect.flatMap(use),
    Effect.provide(ask(url, "core")),
    Effect.scoped,
    Effect.runPromise,
  )

const listPlugins = (url: string) => call(url, (client) => client.ListPlugins())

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
      assert.include(styles, ".text-display-lg")
      assert.deepStrictEqual(await listPlugins(url), { plugins: [], configProblem: null })
    }))

  it("runs a plugin of the config: what it answers, its page, its styles, its files", () =>
    withDaive(
      `import notes from ${NOTES}\nexport default { plugins: [notes({ greeting: "Hello" })] }`,
      async (url) => {
        const { plugins } = await listPlugins(url)
        assert.deepStrictEqual(
          plugins.map(({ id, problem }) => ({ id, problem })),
          [{ id: "notes", problem: null }],
        )
        const list = await RpcClient.make(notes.rpcs).pipe(
          Effect.flatMap((client) =>
            client.AddNote({ note: "again" }).pipe(Effect.andThen(client.ListNotes())),
          ),
          Effect.provide(ask(url, "notes")),
          Effect.scoped,
          Effect.runPromise,
        )
        assert.deepStrictEqual(list, ["Hello", "again"])
        const state = join(projectFolder, ".daive")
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
      await call(url, (client) => client.SaveSettings({ plugin: "notes", values: { most: 20 } }))
      const refused = (values: Record<string, number | boolean>) =>
        call(url, (client) => Effect.flip(client.SaveSettings({ plugin: "notes", values })))
      assert.include(String(await refused({ most: 51 })), "cannot be 51")
      assert.include(String(await refused({ loud: false })), 'fixes "loud"')
      await call(url, (client) =>
        client.SaveSettings({ plugin: "core", values: { theme: "dark" } }),
      )
    })
    await withDaive(config, async (url) => {
      const notes = await call(url, (client) => client.ReadSettings({ plugin: "notes" }))
      assert.deepStrictEqual(notes.values, { loud: true, most: 20 })
      assert.deepStrictEqual(notes.fixed, ["loud"])
      const mine = await call(url, (client) => client.ReadSettings({ plugin: "core" }))
      assert.deepStrictEqual(mine.values, { theme: "dark", home: "/" })
      const quotas = await call(url, (client) => client.ReadQuotas())
      assert.deepStrictEqual(
        quotas.windows.map(({ used }) => used),
        [38, 62],
      )
    })
  })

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
})
