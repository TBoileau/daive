import { assert, describe, it } from "vitest"
import type { SchemaFields } from "../../schema/index.ts"
import { descriptorsOf, filledIn } from "./descriptors.ts"

const NODE: SchemaFields = [
  { name: "name", required: true, type: { kind: "text" } },
  { name: "next", required: false, type: { kind: "ref", to: "node" } },
]

describe("the form of a value", () => {
  it("ends, even when its schema holds itself", () => {
    const drawn = JSON.stringify(descriptorsOf(NODE, { node: NODE }))
    assert.include(drawn, '"kind":"json"')
  })

  it("leaves out what was emptied, and answers for a toggle nobody touched", () => {
    const fields: SchemaFields = [
      { name: "title", required: true, type: { kind: "text" } },
      { name: "deep", required: true, type: { kind: "boolean" } },
      { name: "draft", required: false, type: { kind: "boolean" } },
      { name: "at", required: false, type: { kind: "object", fields: NODE } },
    ]
    assert.deepStrictEqual(filledIn(fields, { title: "", at: { name: "" } }), { deep: false })
  })
})
