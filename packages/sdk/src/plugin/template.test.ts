import { Result } from "effect"
import { assert, describe, expectTypeOf, it } from "vitest"
import { literal } from "../i18n/index.ts"
import { definePlugin } from "./definePlugin.ts"
import {
  canReplace,
  type InputsOf,
  inputFor,
  readInputs,
  shownAs,
  type TemplateInfo,
  templatesOf,
  withReplaced,
} from "./template.ts"

const shownIn = ([one, ...others]: ReadonlyArray<TemplateInfo>) =>
  one && shownAs([one, ...others], one).id

const words = { description: literal(""), icon: "star", when: "" }
const label = literal("It")
const inputs = {
  issue: { kind: "reference", of: "issue", label },
  view: { kind: "view", store: "issues.issues", label, optional: true },
  most: { kind: "number", label, initial: 5, min: 1, max: 10 },
} as const
const plugin = definePlugin("issues", {
  name: literal("Issues"),
  description: literal(""),
  templates: { live: { ...words, name: literal("Live"), inputs, least: { w: 8, h: 1 } } },
})

describe("the templates of a plugin", () => {
  it("are in the catalog under its name, and can go everywhere", () => {
    const [live] = templatesOf(plugin)
    assert.deepInclude(live, {
      ...{ id: "issues.live", from: literal("Issues"), draws: { plugin: "issues", name: "live" } },
      places: ["page", "session", "home", "space"],
      // What it takes is never less than it needs.
      ...{ least: { w: 8, h: 1 }, size: { w: 8, h: 4 } },
    })
  })

  it("are shown in the place of another, the last one that says so, and never in a circle", () => {
    const [live] = templatesOf(plugin)
    if (live === undefined) throw new Error("no template")
    const named = (id: string, insteadOf: string | null) => ({ ...live, id, insteadOf })
    const shown = (...all: ReadonlyArray<ReturnType<typeof named>>) => shownIn(withReplaced(all))
    assert.strictEqual(shown(named("a", null)), "a")
    assert.strictEqual(shown(named("a", null), named("b", "a"), named("c", "b")), "c")
    assert.strictEqual(shown(named("a", null), named("b", "a"), named("c", "a")), "c")
    // Each in the place of the other: none is, and what I placed stays what it was.
    assert.strictEqual(shown(named("a", "b"), named("b", "a")), "a")
    const all = [named("a", null), named("b", "a"), named("c", null)]
    assert.strictEqual(shownIn(withReplaced(all, { a: "c" })), "c")
    assert.strictEqual(shownIn(withReplaced(all, { a: "gone" })), "b")
  })

  it("take the place of one that is given all they need", () => {
    const { issue, view, most } = inputs
    assert.isTrue(canReplace({ inputs: { issue } }, { inputs }))
    assert.isTrue(canReplace({ inputs: { issue, view, most } }, { inputs: { issue } }))
    assert.isFalse(canReplace({ inputs }, { inputs: { view } }))
    assert.isFalse(
      canReplace({ inputs: { issue } }, { inputs: { issue: { ...issue, of: "run" } } }),
    )
    assert.isFalse(canReplace({ inputs: { view: { ...view, optional: false } } }, { inputs }))
  })

  it("draw plain data when nothing else shows it", () => {
    const inputs = { content: { kind: "content", label } } as const
    const text = { type: "text", text: "Hi" }
    assert.deepStrictEqual(readInputs(inputs, { content: text }), Result.succeed({ content: text }))
    assert.isTrue(Result.isFailure(readInputs(inputs, { content: { type: "text" } })))
    assert.isTrue(Result.isFailure(readInputs(inputs, {})))
  })

  it("need a name that an address can hold", () => {
    const templates = { "a.b": { ...words, name: literal("") } }
    assert.throws(() =>
      definePlugin("x", { name: literal(""), description: literal(""), templates }),
    )
  })

  it("are given what each input holds", () => {
    expectTypeOf<InputsOf<typeof inputs>>().toEqualTypeOf<{
      readonly issue: string
      readonly view: string | null
      readonly most: number
    }>()
    const read = (values: Parameters<typeof readInputs>[1]) => readInputs(inputs, values)
    assert.deepStrictEqual(
      read({ issue: "1", gone: true }),
      Result.succeed({ issue: "1", view: null, most: 5 }),
    )
    for (const [wrong, input] of [
      [{}, "issue"],
      [{ issue: 1 }, "issue"],
      [{ issue: "1", view: 2 }, "view"],
      [{ issue: "1", most: 50 }, "most"],
    ] as const) {
      const result = read(wrong)
      assert.strictEqual(Result.isFailure(result) ? result.failure.input : null, input)
    }
  })

  it("are offered for the one thing they need", () => {
    assert.strictEqual(inputFor({ inputs }, "issue"), "issue")
    assert.isNull(inputFor({ inputs }, "run"))
    const two = { ...inputs, run: { kind: "reference", of: "run", label } } as const
    assert.isNull(inputFor({ inputs: two }, "issue"))
    assert.isNull(inputFor({ inputs: {} }, "issue"))
  })
})
