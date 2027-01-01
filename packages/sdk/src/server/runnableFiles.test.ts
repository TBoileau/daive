import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { literal } from "../i18n/index.ts"
import { memoryFiles, pluginServices } from "../testing/index.ts"
import { EMPTY_HEAD } from "../work/index.ts"
import { Contracts } from "./Contracts.ts"
import { quoted } from "./quoted.ts"
import { type RunnableFilesOptions, serveRunnableFiles } from "./runnableFiles.ts"
import { runnableContract, serveRunnables } from "./work.ts"

const REVIEW = `---
name: Review
inputs:
  type: object
  properties:
    tone:
      type: string
      enum: [kind, short]
  required: [tone]
  additionalProperties: false
tool:
  name: review
  effect: read
loud: true
---

Read the code.
`

const kind: RunnableFilesOptions<{ readonly loud: boolean }> = {
  ...{ id: "poem", name: literal("Poem"), icon: "feather", folder: "poems", extension: ".md" },
  ...{ more: Schema.Struct({ loud: Schema.Boolean }), initial: { loud: false } },
  href: (id) => `/poems/${id}`,
  run: ({ source, loud }) => Effect.succeed(loud ? source.toUpperCase() : source),
}
const given = (files: Readonly<Record<string, string>>) => {
  const memory = memoryFiles(files)
  return { files: memory.files, layer: Layer.merge(pluginServices("poems"), memory.layer) }
}

describe("what runs, in files", () => {
  it.effect("is read with its head, and run with what it says", () => {
    const { layer } = given({ "daive/poems/review.md": REVIEW })
    return Effect.gen(function* () {
      const files = yield* serveRunnableFiles(kind)
      const [one] = (yield* files.all).found
      assert.deepInclude(one, { id: "review", name: "Review", loud: true, offered: true })
      assert.deepStrictEqual(one?.inputs, [
        { name: "tone", required: true, type: { kind: "choice", options: ["kind", "short"] } },
      ])
      const [served] = yield* Contracts.use((contracts) => contracts.sources(runnableContract))
      const { runnables } = yield* served?.list ?? Effect.die("none")
      assert.strictEqual(runnables[0]?.href, "/poems/review")
      assert.strictEqual(runnables[0]?.digest, one?.version)
      assert.strictEqual(
        yield* served?.run("review", { digest: one?.version } as never) ?? Effect.void,
        "READ THE CODE.\n",
      )
      const other = served?.run("review", { digest: "before" } as never) ?? Effect.void
      assert.include((yield* Effect.flip(other)).message, "changed")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("keeps what is not its usual value, and gives back what it kept", () => {
    const { files, layer } = given({})
    return Effect.gen(function* () {
      const poems = yield* serveRunnableFiles(kind)
      const poem = { ...EMPTY_HEAD, name: "Morning", loud: false, source: "---\nSing.\n---" }
      assert.strictEqual(yield* poems.save(null, null, poem), "morning")
      assert.strictEqual(
        files.get("daive/poems/morning.md"),
        "---\nname: Morning\n---\n\n---\nSing.\n---\n",
      )
      const [read] = (yield* poems.all).found
      assert.strictEqual(read?.source.trim(), poem.source)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("leaves what a person wrote in the head, and the ends of the lines", () => {
    const written = REVIEW.replace("name: Review", "# Asked by ENG-1\nname: Review # short")
    const { files, layer } = given({ "daive/poems/review.md": written.replace(/\n/g, "\r\n") })
    return Effect.gen(function* () {
      const poems = yield* serveRunnableFiles(kind)
      const [read] = (yield* poems.all).found
      if (read === undefined) return assert.fail("It is not read.")
      const { id, version, file: _, digest: __, neverAlone: ___, ...poem } = read
      yield* poems.save(id, version, { ...poem, description: "Reads it", loud: false })
      const after = files.get("daive/poems/review.md") ?? ""
      assert.notMatch(after, /[^\r]\n/)
      assert.strictEqual(
        after.replace(/\r\n/g, "\n"),
        written.replace("loud: true", "description: Reads it"),
      )
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("says which files cannot be read, and why", () => {
    const { layer } = given({
      "daive/poems/bare.md": "Sing.",
      "daive/poems/typo.md": "---\nname: A\nation: [issues.read]\n---\nSing.",
      "daive/poems/yaml.md": "---\nname: [\n---\nSing.",
    })
    return Effect.gen(function* () {
      const { found, problems } = yield* (yield* serveRunnableFiles(kind)).all
      assert.isEmpty(found)
      assert.deepStrictEqual(
        problems.map(({ file }) => file),
        ["daive/poems/bare.md", "daive/poems/typo.md", "daive/poems/yaml.md"],
      )
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("does not take the name of a tool that exists, whatever its kind", () => {
    const { layer } = given({ "daive/poems/review.md": REVIEW })
    return Effect.gen(function* () {
      const poems = yield* serveRunnableFiles(kind)
      const tool = { name: "review", effect: "write" } as const
      yield* serveRunnables({
        ...{ id: "task", name: literal("Task"), icon: "list" },
        list: Effect.succeed({ runnables: [], problems: [] }),
        run: () => Effect.void,
      })
      const other = { ...EMPTY_HEAD, loud: false, tool, name: "Other", source: "Sing." }
      assert.include((yield* Effect.flip(poems.save(null, null, other))).message, "Review")
      const version = (yield* poems.all).found[0]?.version ?? null
      assert.strictEqual(yield* poems.save("review", version, other), "review")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("writes no head that would end before its end", () => {
    const { layer } = given({})
    return Effect.gen(function* () {
      const codes = yield* serveRunnableFiles({ ...kind, opens: "/*---", closes: "---*/" })
      const code = { ...EMPTY_HEAD, name: "*/ alert()", loud: false, source: "x" }
      assert.include((yield* Effect.flip(codes.save(null, null, code))).message, "*/")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })
})

it("quotes each line, whatever ends it", () => {
  assert.strictEqual(quoted("a\n\n## b\r## c\u2028d"), "> a\n>\n> ## b\n> ## c\n> d")
})
