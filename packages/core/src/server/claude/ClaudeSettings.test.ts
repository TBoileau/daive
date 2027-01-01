import {
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { NodeServices } from "@effect/platform-node"
import { Effect, Layer, Redacted } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import type { ClaudeSettingsChange, ClaudeSettingsView } from "../../shared/claudeSettings.ts"
import { ClaudeSettings } from "./ClaudeSettings.ts"

const SECRET = "sk-ant-0123456789abcdef"

let folder: string
let file: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "daive-claude-"))
  file = join(folder, "settings.json")
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const run = <A, E>(use: (settings: ClaudeSettings["Service"]) => Effect.Effect<A, E>) =>
  ClaudeSettings.use(use).pipe(
    Effect.provide(ClaudeSettings.layer(folder).pipe(Layer.provide(NodeServices.layer))),
    Effect.runPromise,
  )

const read = () => run((settings) => settings.read)
const shownIn = ({ state }: ClaudeSettingsView) => (state._tag === "Present" ? state.document : {})
const model = (name: string) => ({ _tag: "Patch", patch: { model: name } }) as const
const onDisk = () => JSON.parse(readFileSync(file, "utf8"))

describe("ClaudeSettings", () => {
  it("creates the file with the first change", async () => {
    assert.deepStrictEqual(await read(), { path: file, state: { _tag: "Missing" } })
    await run((one) => one.save({ on: {}, change: model("opus"), secrets: {} }))
    assert.strictEqual(readFileSync(file, "utf8"), '{\n  "model": "opus"\n}\n')
    assert.deepStrictEqual(readdirSync(folder), ["settings.json"])
  })

  it("keeps the keys it does not know, and never gives a secret of env", async () => {
    writeFileSync(file, JSON.stringify({ env: { DEBUG: "1", ANTHROPIC_API_KEY: SECRET }, x: [1] }))
    const view = await read()
    assert.notInclude(JSON.stringify(view), SECRET)
    assert.deepStrictEqual(view.state._tag === "Present" && view.state.hidden, [
      "ANTHROPIC_API_KEY",
    ])
    await run((one) => one.save({ on: shownIn(view), change: model("opus"), secrets: {} }))
    assert.deepStrictEqual(onDisk(), {
      env: { DEBUG: "1", ANTHROPIC_API_KEY: SECRET },
      x: [1],
      model: "opus",
    })
  })

  it("sets and removes a secret only when it is named", async () => {
    writeFileSync(file, JSON.stringify({ env: { ANTHROPIC_API_KEY: SECRET } }))
    const on = shownIn(await read())
    const change = { _tag: "Patch", patch: {} } as const
    const refused = await run((one) =>
      Effect.flip(one.save({ on, change, secrets: { A_TOKEN: Redacted.make(" ") } })),
    )
    assert.include(refused.message, "A_TOKEN is empty")
    await run((one) =>
      one.save({
        on,
        change,
        secrets: { ANTHROPIC_API_KEY: null, A_TOKEN: Redacted.make("new") },
      }),
    )
    assert.deepStrictEqual(onDisk(), { env: { A_TOKEN: "new" } })
  })

  it("writes nothing over what changed since, nor over a broken file", async () => {
    writeFileSync(file, '{ "model": "haiku", "x": 1 }')
    const on = shownIn(await read())
    const save = (change: ClaudeSettingsChange = model("opus")) =>
      run((one) => Effect.flip(one.save({ on, change, secrets: {} })))
    writeFileSync(file, '{ "model": "sonnet", "x": 1 }')
    assert.include((await save()).message, "changed since")
    assert.include((await save({ _tag: "Replace", document: {} })).message, "changed since")
    assert.deepStrictEqual(onDisk(), { model: "sonnet", x: 1 })

    const broken = `{\n  "env": { "ANTHROPIC_API_KEY": "${SECRET}" },\n  oops\n}`
    writeFileSync(file, broken)
    assert.deepStrictEqual((await read()).state, { _tag: "Broken", line: 3, notObject: false })
    assert.include((await save()).message, "not a valid JSON object")
    assert.strictEqual(readFileSync(file, "utf8"), broken)
  })

  it("keeps what changed beside the change, and takes the same one twice", async () => {
    writeFileSync(file, '{ "model": "haiku" }')
    const on = shownIn(await read())
    writeFileSync(file, '{ "model": "haiku", "permissions": { "allow": ["Read"] } }')
    const save = { on, change: model("opus"), secrets: {} }
    await run((one) => Effect.all([one.save(save), one.save(save)]))
    assert.deepStrictEqual(onDisk(), { model: "opus", permissions: { allow: ["Read"] } })
  })

  it("writes where a link leads, and keeps the link and the mode", async () => {
    const dotfile = join(folder, "dotfile.json")
    writeFileSync(dotfile, "{}", { mode: 0o640 })
    symlinkSync(dotfile, file)
    const on = shownIn(await read())
    await run((one) => one.save({ on, change: model("opus"), secrets: {} }))
    assert.isTrue(lstatSync(file).isSymbolicLink())
    assert.deepStrictEqual(JSON.parse(readFileSync(dotfile, "utf8")), { model: "opus" })
    assert.strictEqual(statSync(dotfile).mode & 0o777, 0o640)
  })

  it("keeps a new file that holds a secret to the person alone", async () => {
    await run((one) =>
      one.save({
        on: {},
        change: { _tag: "Patch", patch: {} },
        secrets: { A_TOKEN: Redacted.make(SECRET) },
      }),
    )
    assert.strictEqual(statSync(file).mode & 0o777, 0o600)
  })
})
