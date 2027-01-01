import type { SchemaFields, SchemaType } from "@daive/sdk/schema"
import { assert, describe, it } from "vitest"
import { fill, namesIn, unknownName } from "./fill.ts"
import { misfits } from "./misfits.ts"
import { propsModule } from "./types.ts"

const one = (type: SchemaType, required = true): SchemaFields => [{ name: "a", required, type }]
const ISSUE: SchemaFields = [
  { name: "title", required: true, type: { kind: "text" } },
  { name: "parent", required: false, type: { kind: "ref", to: "Issue" } },
]
const issues = one({ kind: "list", of: { kind: "ref", to: "Issue" } })

describe("what a script gives", () => {
  const keys = (given: SchemaFields, wanted: SchemaFields, named = {}) =>
    misfits(given, wanted, named).map((text) => ("key" in text ? text.key.split(".")[1] : ""))

  it("fits when each field is there and can be read", () => {
    const text = one({ kind: "text" })
    assert.isEmpty(keys(one({ kind: "choice", options: ["x"] }), text))
    assert.isEmpty(keys([], one({ kind: "text" }, false)))
    assert.isEmpty(keys(issues, issues, { Issue: ISSUE }))
    assert.isEmpty(keys(one({ kind: "number" }), one({ kind: "json" })))
    assert.deepStrictEqual(keys([], text), ["misfitAbsent"])
    assert.deepStrictEqual(keys(one({ kind: "text" }, false), text), ["misfitOptional"])
    assert.deepStrictEqual(keys(text, one({ kind: "number" })), ["misfitType"])
    const narrow = one({ kind: "choice", options: ["y"] })
    assert.deepStrictEqual(keys(one({ kind: "choice", options: ["x", "y"] }), narrow), [
      "misfitType",
    ])
  })

  it("is compared through the schemas of the project, one that holds itself too", () => {
    const other = one({ kind: "list", of: { kind: "ref", to: "Ticket" } })
    const Ticket = [ISSUE[0], { ...ISSUE[1], type: { kind: "ref", to: "Ticket" } }]
    assert.isEmpty(keys(other, issues, { Issue: ISSUE, Ticket }))
    assert.deepStrictEqual(keys(other, issues, { Issue: ISSUE, Ticket: [] }), ["misfitAbsent"])
  })
})

describe("a text", () => {
  it("has its data put in it, a list item by item", () => {
    const source =
      "# {{ title }}\n{{#issues}}\n- {{ key }} of {{ title }}\n{{/issues}}\n{{#tags}}<{{ . }}>{{/tags}}{{#none}}no{{/none}}"
    const data = { title: "All", issues: [{ key: "A-1" }, { key: "A-2" }], tags: ["x", "y"] }
    assert.strictEqual(fill(source, data), "# All\n- A-1 of All\n- A-2 of All\n<x><y>")
    assert.throws(() => fill("{{#a}}{{/b}}", {}), "closes nothing")
  })

  it("names only what the data have", () => {
    const source = "{{#a}}{{ title }} {{ parent.title }}{{/a}}"
    assert.isNull(unknownName(source, issues, { Issue: ISSUE }))
    assert.isNull(unknownName(source, issues))
    assert.strictEqual(unknownName("{{#a}}{{ nope }}{{/a}}", issues, { Issue: ISSUE }), "nope")
    assert.include(namesIn(issues, { Issue: ISSUE }), "#a")
    assert.include(namesIn(issues, { Issue: ISSUE }), "parent.title")
  })
})

it("the type of the data follows their schema", () => {
  const module = propsModule(issues, { Issue: ISSUE })
  assert.include(module, "readonly a: ReadonlyArray<Issue>")
  assert.include(module, "readonly parent?: Issue")
})
