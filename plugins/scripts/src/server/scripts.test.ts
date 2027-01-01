import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { Failure } from "@daive/sdk/plugin"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Fiber } from "effect"
import { importsIn } from "./imports.ts"
import { lookAt } from "./lookAt.ts"
import { runScript, type ScriptJob } from "./runScript.ts"

const project = (files: Readonly<Record<string, string>>) =>
  Effect.acquireRelease(
    Effect.promise(async () => {
      const folder = await mkdtemp(join(tmpdir(), "daive-scripts-"))
      for (const [file, content] of Object.entries(files)) {
        await mkdir(dirname(join(folder, file)), { recursive: true })
        await writeFile(join(folder, file), content)
      }
      return folder
    }),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  )

const HEAD = 'import { defineScript } from "@daive/sdk/script"\n'
/** Runs `code` alone in its project, and gives all it did. */
const ran = Effect.fnUntraced(function* (code: string, over: Partial<ScriptJob> = {}) {
  const folder = yield* project({ "a.ts": HEAD + code })
  const said: Array<string> = []
  const exit = yield* runScript({
    ...{ file: join(folder, "a.ts"), folder },
    given: { event: null, item: null, inputs: { n: 2 }, variables: { Team: "ENG" } },
    act: (action, input) => Effect.succeed({ action, input }),
    say: (...texts) => Effect.sync(() => void said.push(...texts)),
    ...over,
  }).pipe(Effect.result)
  return { said, exit }
})

describe("a script", () => {
  it.live("is given what it takes, acts through Daive, and gives its value", () =>
    Effect.gen(function* () {
      const { said, exit } = yield* ran(`export default defineScript(async (c) => {
        c.log("for", c.variables.Team)
        const both = await Promise.all([c.act("a.b", { x: 1 }), c.act("c.d")])
        return { n: c.inputs.n, both }
      })`)
      assert.deepStrictEqual(said, ["for ENG"])
      assert.deepInclude(exit, {
        success: {
          n: 2,
          both: [
            { action: "a.b", input: { x: 1 } },
            { action: "c.d", input: {} },
          ],
        },
      })
    }).pipe(Effect.scoped),
  )

  it.live("says why it gives nothing", () =>
    Effect.gen(function* () {
      const problems = {
        "export default 1": "exports no script",
        "export default defineScript(() => { throw new Error('No luck') })": "No luck",
        "export default defineScript(() => 1n)": "BigInt",
        "export default defineScript(({ act }) => act('a.b'))": "I said no",
        "process.exit(3)": "3",
      }
      const act = () => Effect.fail(Failure.of("I said no"))
      for (const [code, problem] of Object.entries(problems)) {
        const { exit } = yield* ran(code, { act })
        assert.include(exit._tag === "Failure" ? exit.failure.message : "it gave", problem, code)
      }
      assert.deepInclude((yield* ran("export default defineScript(() => {})")).exit, {
        success: null,
      })
    }).pipe(Effect.scoped),
  )

  it.live("ends once all it asked is done, and fails when one it did not wait for is refused", () =>
    Effect.gen(function* () {
      const did: Array<string> = []
      const code = `export default defineScript(({ act }) => {
        act("a.b").then(() => act("c.d"))
      })`
      yield* ran(code, {
        act: (action) => Effect.sync(() => void did.push(action)).pipe(Effect.delay("50 millis")),
      })
      assert.deepStrictEqual(did, ["a.b", "c.d"])
      const { exit } = yield* ran('export default defineScript(({ act }) => void act("a.b"))', {
        act: () => Effect.fail(Failure.of("I said no")),
      })
      assert.include(exit._tag === "Failure" ? exit.failure.message : "it gave", "I said no")
    }).pipe(Effect.scoped),
  )

  it.live("is told when it asks for nothing that can be done", () =>
    Effect.gen(function* () {
      for (const asked of ["act(undefined)", 'act("a.b", () => 1)', "process.send({})"]) {
        const { exit } = yield* ran(
          `export default defineScript(async ({ act }) => { await ${asked}; await new Promise((end) => setTimeout(end, 5000)) })`,
        )
        assert.strictEqual(exit._tag, "Failure", asked)
      }
    }).pipe(Effect.scoped),
  )

  it.live("takes what it started with it", () =>
    Effect.gen(function* () {
      const { exit } = yield* ran(`import { spawn } from "node:child_process"
        export default defineScript(() => spawn("sleep", ["60"], { stdio: "ignore" }).pid)`)
      const pid = Number(exit._tag === "Success" ? exit.success : 0)
      yield* Effect.sleep("100 millis")
      assert.throws(() => process.kill(pid, 0))
    }).pipe(Effect.scoped),
  )

  it.live("stops with what runs it, even one that never ends", () =>
    Effect.gen(function* () {
      const running = yield* Effect.forkScoped(
        ran("export default defineScript(() => { while (true) {} })"),
      )
      yield* Effect.sleep("400 millis")
      yield* Fiber.interrupt(running)
    }).pipe(Effect.scoped),
  )
})

describe("what a script runs", () => {
  const look = (folder: string, source: string) =>
    lookAt(folder, { file: "daive/scripts/a.ts", source, version: "1" })

  it.live("is marked with all it imports", () =>
    Effect.gen(function* () {
      const folder = yield* project({
        "daive/labels.ts": 'import "./more.ts"',
        "daive/more.ts": "1",
        "daive/scripts/a.ts": "",
      })
      const source = `${HEAD}import "../labels.ts"\nimport "node:fs"`
      const before = yield* look(folder, source)
      assert.isNull(before.neverAlone)
      yield* Effect.promise(() => writeFile(join(folder, "daive/more.ts"), "2"))
      assert.notStrictEqual((yield* look(folder, source)).digest, before.digest)
    }).pipe(Effect.scoped),
  )

  it.live("is started by a person alone when it cannot be followed", () =>
    Effect.gen(function* () {
      const folder = yield* project({ "node_modules/outside/index.js": "" })
      for (const code of ['import "./gone.ts"', 'import "nothing"', "import(name)"]) {
        assert.isNotNull((yield* look(folder, code)).neverAlone, code)
      }
      assert.isNull((yield* look(folder, 'import "outside"')).neverAlone)
    }).pipe(Effect.scoped),
  )

  it.live("names all it imports, and nothing else", () =>
    Effect.promise(async () => {
      const code = `
        import a from "./a.ts"
        import /* why */ "../b.ts"
        import type { T } from "./types.ts"
        export * from // here
          "./d.ts"
        await import(
          "./c.ts")
        const label: string = Buffer.from("aGk=", "base64") + "Moved from 'todo' to 'done'"`
      assert.deepStrictEqual(await importsIn("a.ts", code), {
        names: ["./a.ts", "../b.ts", "./d.ts", "./c.ts"],
        unseen: null,
      })
      for (const other of [
        ...["import(name)", 'require("./a.ts")', "eval(text)", "const ="],
        ...['import "node:worker_threads"', 'process.getBuiltinModule("module")'],
      ]) {
        assert.isNotNull((await importsIn("a.ts", other)).unseen, other)
      }
    }),
  )
})
