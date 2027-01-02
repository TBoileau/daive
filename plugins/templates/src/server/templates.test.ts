import { literal } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import type { SchemaFields } from "@daive/sdk/schema"
import { Contracts, Runner, serveRunnables, templateContract } from "@daive/sdk/server"
import { memoryFiles, pluginServices } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Deferred, Effect, Layer, type Schema } from "effect"
import { RpcTest } from "effect/rpc"
import type { Page } from "../shared/page.ts"
import { templates } from "../shared/plugin.ts"
import { STORE_STARTS } from "../shared/storeStarters.ts"
import { STARTERS, type Template } from "../shared/template.ts"
import { answers } from "./index.ts"

const TOTAL: SchemaFields = [{ name: "total", required: true, type: { kind: "number" } }]
const text: Template = {
  ...{
    name: "Count",
    description: "",
    icon: "hash",
    kind: "text",
    fields: TOTAL,
    example: { total: 2 },
    catalog: null,
  },
  source: "There are {{ total }} notes.\n",
}
const view: Template = {
  name: "Hello",
  description: "",
  icon: null,
  kind: "view",
  ...STARTERS.view,
}
const page: Page = {
  ...{ name: "Notes", description: "", icon: "hash", template: "count", form: "page" },
  script: { kind: "task", id: "count" },
}

/** Runs one after the other what ends as `ends` say. */
const makeRunner = (...ends: ReadonlyArray<Deferred.Deferred<Schema.Json, Failure>>) => {
  const left = [...ends]
  return Layer.succeed(
    Runner,
    Runner.of({
      start: ({ id }) =>
        Effect.sync(() => {
          const end = left.shift()
          return {
            href: `/automations/runs/${id}`,
            outputs: end === undefined ? Effect.never : Deferred.await(end),
          }
        }),
    }),
  )
}
const task = (outputs: SchemaFields) =>
  serveRunnables({
    ...{ id: "task", name: literal("Task"), icon: "play" },
    run: () => Effect.void,
    list: Effect.succeed({
      problems: [],
      runnables: [
        {
          ...{ id: "count", name: "Count", description: "", icon: null, tint: null, on: [] },
          ...{ inputs: [], outputs, actions: [], offered: true, tool: null, href: "/notes" },
          ...{ digest: "1", neverAlone: null },
        },
      ],
    }),
  })

const client = RpcTest.makeClient(templates.rpcs)
const { files, layer } = memoryFiles()
const plugin = (runner = makeRunner()) => {
  files.clear()
  return answers().pipe(
    Layer.provideMerge(Layer.mergeAll(pluginServices("templates"), layer, runner)),
  )
}

describe("a template", () => {
  it.effect("is one file, with what its data are at its top", () =>
    Effect.gen(function* () {
      const ask = yield* client
      const made = yield* ask.SaveTemplate({ id: null, was: null, template: view })
      assert.deepStrictEqual(made, { id: "hello", problem: null })
      yield* ask.SaveTemplate({ id: null, was: null, template: text })
      assert.isTrue(files.get("daive/templates/hello.tsx")?.startsWith("/*---\nname: Hello\n"))
      assert.isTrue(files.get("daive/templates/count.md")?.startsWith("---\nname: Count\n"))

      const { templates: all, problems } = yield* ask.ListTemplates()
      assert.isEmpty(problems)
      const [count, hello] = all
      assert.deepInclude(count, text)
      assert.deepInclude(hello, view)
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )

  it.effect("is never saved over what someone else wrote", () =>
    Effect.gen(function* () {
      const ask = yield* client
      yield* ask.SaveTemplate({ id: null, was: null, template: text })
      const file = "daive/templates/count.md"
      const was = files.get(file) ?? ""
      files.set(file, was.replace("notes", "things"))
      yield* Effect.flip(ask.SaveTemplate({ id: "count", was, template: text }))
      assert.include(files.get(file), "things")
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )

  it.effect("keeps its id when it is renamed", () =>
    Effect.gen(function* () {
      const ask = yield* client
      yield* ask.SaveTemplate({ id: null, was: null, template: text })
      const [saved] = (yield* ask.ListTemplates()).templates
      const template = { ...text, name: "Total" }
      const { id } = yield* ask.SaveTemplate({ id: "count", was: saved?.version ?? "", template })
      assert.strictEqual(id, "count")
      const [renamed] = (yield* ask.ListTemplates()).templates
      assert.deepInclude(renamed, { id: "count", name: "Total", icon: "hash" })
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )

  it.effect("says what is wrong in it", () =>
    Effect.gen(function* () {
      const ask = yield* client
      const problem = (template: Template) =>
        Effect.map(ask.SaveTemplate({ id: null, was: null, template }), (made) =>
          JSON.stringify(made.problem),
        )
      assert.include(yield* problem({ ...text, source: "{{ totl }}" }), "totl")
      assert.include(yield* problem({ ...text, source: "{{#total}}" }), "not closed")
      assert.include(yield* problem({ ...view, source: "export default () => <p>" }), "(1:")
      const wrong = { ...text, example: { total: "two" } }
      yield* Effect.flip(ask.SaveTemplate({ id: null, was: null, template: wrong }))
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )
})

describe("a template of the catalog", () => {
  const mine: Template = {
    ...{ name: "Left", description: "", ...STORE_STARTS.digest },
    catalog: { ...STORE_STARTS.digest.catalog, when: "To look.", insteadOf: "things.things.list" },
  }
  it.effect("is listed with those of the plugins, and keeps what it asks for in its file", () =>
    Effect.gen(function* () {
      const ask = yield* client
      // What a hand left there is of no use once the stores fill it.
      const given = { ...mine, example: { total: "two" } }
      const { id, problem } = yield* ask.SaveTemplate({ id: null, was: null, template: given })
      assert.strictEqual(id, "left")
      // No plugin has the store it reads here: it is saved all the same.
      assert.include(JSON.stringify(problem), "noStore")
      assert.include(files.get("daive/templates/left.md"), "catalog:\n  when: To look.\n")
      const [saved] = (yield* ask.ListTemplates()).templates
      assert.deepInclude(saved, mine)
      const [served] = yield* (yield* Contracts).sources(templateContract)
      const [listed] = yield* served?.all ?? Effect.succeed([])
      assert.deepInclude(listed, { id: "templates.left", when: "To look." })
      assert.deepInclude(listed, {
        draws: { plugin: "templates", name: "mine" },
        insteadOf: "things.things.list",
      })
      assert.deepInclude(listed?.inputs.view, { kind: "view", optional: true })
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )

  it.effect("is not for a page, which a script fills", () =>
    Effect.gen(function* () {
      const ask = yield* client
      yield* task(TOTAL)
      yield* ask.SaveTemplate({ id: null, was: null, template: { ...mine, name: "Count" } })
      const refused = yield* Effect.flip(ask.SavePage({ id: null, was: null, page }))
      assert.include(JSON.stringify(refused.reason), "filledByStores")
      // Nor does one become such a template while a page shows it.
      yield* ask.SaveTemplate({ id: null, was: null, template: { ...text, name: "Total" } })
      yield* ask.SavePage({ id: null, was: null, page: { ...page, template: "total" } })
      const was = (yield* ask.ListTemplates()).templates.find((one) => one.id === "total")
      const taken = ask.SaveTemplate({
        ...{ id: "total", was: was?.version ?? null },
        template: { ...mine, name: "Total" },
      })
      assert.include(JSON.stringify((yield* Effect.flip(taken)).reason), "usedByPages")
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )
})

describe("a view", () => {
  it.effect("is a document that reaches nothing, and imports React alone", () =>
    Effect.gen(function* () {
      const ask = yield* client
      const evil = `${STARTERS.view.source}\nconst a = "</script><script>alert(1)</script>"\nconsole.log(a)`
      const { html } = yield* ask.DrawView({ source: evil })
      const [inner = ""] = /srcdoc="[^"]*"/.exec(html ?? "") ?? []
      const outer = (html ?? "").replace(inner, "")
      for (const part of [inner, outer]) {
        assert.include(part, "default-src 'none'")
        assert.include(part, "frame-src 'none'")
        assert.notMatch(part, /script-src[^;]*unsafe/)
      }
      assert.deepStrictEqual(outer.match(/sandbox="[^"]*"/g), ['sandbox="allow-scripts"'])
      assert.match(inner, /var daiveView ?=/)
      assert.notInclude(outer, "alert(1)")
      // Its runtime and itself: what it says does not open another one.
      assert.lengthOf(inner.match(/&lt;\/script>/g) ?? [], 2)

      for (const module of ["node:fs", "./secret.json", "react-dom"]) {
        const source = `import * as it from "${module}"\nexport default () => <p>{String(it)}</p>`
        const { html, problem } = yield* ask.DrawView({ source })
        assert.isNull(html)
        assert.include(JSON.stringify(problem), module)
      }
      // A builder would put the file in the document.
      for (const read of [
        'new URL("/etc/hosts", import.meta.url).href',
        "`$" + "{new URL('../../package.json', import /* */ .meta.url)}`",
        'import.meta.glob("/**")',
        "import.meta.env.HOME",
      ]) {
        const source = `export default () => <p>{String(${read})}</p>`
        const { html, problem } = yield* ask.DrawView({ source })
        assert.isNull(html, read)
        assert.include(JSON.stringify(problem), "noImportMeta")
      }
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )
})

/** What a page reads once its script is over. */
const ended = <A extends { readonly running: boolean }, E>(read: Effect.Effect<A, E>) =>
  Effect.repeat(Effect.andThen(Effect.yieldNow, read), { until: ({ running }) => !running })

describe("a page", () => {
  it.effect("is filled by what its script gives, and keeps it when the next run fails", () =>
    Effect.gen(function* () {
      const end = yield* Deferred.make<Schema.Json, Failure>()
      const failing = yield* Deferred.make<Schema.Json, Failure>()
      yield* Effect.gen(function* () {
        const ask = yield* client
        yield* task(TOTAL)
        yield* ask.SaveTemplate({ id: null, was: null, template: text })
        const { id, missing } = yield* ask.SavePage({ id: null, was: null, page })
        assert.deepStrictEqual([id, missing], ["notes", []])
        const { href } = yield* ask.StartPage({ id, inputs: {} })
        assert.strictEqual(href, "/automations/runs/count")
        // Where I answer what it asks me.
        assert.deepInclude(yield* ask.ReadPage({ id }), { running: true, href })
        yield* Effect.flip(ask.StartPage({ id, inputs: {} }))

        yield* Deferred.succeed(end, { total: 3 })
        const shown = yield* ended(ask.ReadPage({ id }))
        assert.deepStrictEqual(shown.given?.data, { total: 3 })

        yield* ask.StartPage({ id, inputs: {} })
        yield* Deferred.fail(failing, Failure.of("No answer."))
        const after = yield* ended(ask.ReadPage({ id }))
        assert.deepStrictEqual(after.problem, literal("No answer."))
        assert.deepStrictEqual(after.given, shown.given)

        yield* Effect.flip(ask.RemoveTemplate({ id: "count" }))
        yield* ask.RemovePage({ id })
        yield* ask.RemoveTemplate({ id: "count" })
      }).pipe(Effect.scoped, Effect.provide(plugin(makeRunner(end, failing))))
    }),
  )

  it.effect("does not start while its script does not give what the template needs", () =>
    Effect.gen(function* () {
      const ask = yield* client
      yield* task([])
      yield* ask.SaveTemplate({ id: null, was: null, template: text })
      const { id, missing } = yield* ask.SavePage({ id: null, was: null, page })
      assert.include(JSON.stringify(missing), "misfitAbsent")
      const refused = yield* Effect.flip(ask.StartPage({ id, inputs: {} }))
      assert.include(JSON.stringify(refused.reason), "misfitAbsent")
      assert.isFalse((yield* ask.ReadPage({ id })).running)
    }).pipe(Effect.scoped, Effect.provide(plugin())),
  )
})
