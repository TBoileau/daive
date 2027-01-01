import { assert, describe, it } from "vitest"
import type { SchemaFields } from "../../schema/index.ts"
import { descriptorsOf, filledIn, unfinishedIn } from "./descriptors.ts"

const NODE: SchemaFields = [
  { name: "name", required: true, type: { kind: "text" } },
  { name: "next", required: false, type: { kind: "ref", to: "node" } },
]

describe("the form of a value", () => {
  it("ends, even when its schema holds itself", () => {
    const drawn = JSON.stringify(descriptorsOf(NODE, { node: NODE }))
    assert.include(drawn, '"kind":"json"')
  })

  it("waits for a JSON that is being typed", () => {
    const fields: SchemaFields = [{ name: "a", required: true, type: { kind: "json" } }]
    assert.isDefined(unfinishedIn(fields, { a: '{"b": 1' }))
    assert.isUndefined(unfinishedIn(fields, { a: "a word" }))
  })

  it("leaves out what was emptied, and answers for a toggle nobody touched", () => {
    const fields: SchemaFields = [
      { name: "title", required: true, type: { kind: "text" } },
      { name: "deep", required: true, type: { kind: "boolean" } },
      { name: "draft", required: false, type: { kind: "boolean" } },
      { name: "at", required: false, type: { kind: "object", fields: NODE } },
    ]
    assert.deepStrictEqual(filledIn(fields, { title: "", at: { name: "" } }), { deep: false })
    const object: SchemaFields = [
      { name: "at", required: true, type: { kind: "object", fields } },
      { name: "all", required: true, type: { kind: "list", of: { kind: "text" } } },
    ]
    assert.deepStrictEqual(filledIn(object, { at: null }), { at: { deep: false }, all: [] })
  })
})
