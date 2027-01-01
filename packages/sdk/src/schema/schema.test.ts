import { Result } from "effect"
import { assert, describe, it } from "vitest"
import {
  fieldsOfJsonSchema,
  jsonSchemaOf,
  readValue,
  type SchemaFields,
  Unreadable,
} from "./index.ts"

const field = (name: string, type: SchemaFields[number]["type"], required = true) => ({
  name,
  required,
  type,
})
const FIELDS: SchemaFields = [
  { ...field("title", { kind: "text" }), label: "Title", help: "Short" },
  field("due", { kind: "date" }, false),
  field("severity", { kind: "choice", options: ["low", "high"] }),
  field("steps", {
    kind: "list",
    of: { kind: "object", fields: [field("link", { kind: "url" })] },
  }),
  field("owner", { kind: "ref", to: "person" }, false),
]
const NAMED = {
  person: [field("name", { kind: "text" }), field("boss", { kind: "ref", to: "person" }, false)],
}
const VALUE = { title: "A", severity: "low", steps: [{ link: "https://a.b" }] }

describe("a value described by a person", () => {
  const reads = (value: unknown) => Result.isSuccess(readValue(FIELDS, value, NAMED))

  it("is read at any depth", () => {
    assert.isTrue(reads(VALUE))
    assert.isTrue(reads({ ...VALUE, owner: { name: "Ana", boss: { name: "Li" } } }))
    assert.isFalse(reads({ ...VALUE, owner: { name: "Ana", boss: {} } }))
    assert.isFalse(reads({ ...VALUE, severity: "none" }))
    assert.isFalse(reads({ ...VALUE, steps: [{ link: "javascript:alert(1)" }] }))
    assert.isFalse(reads({ ...VALUE, due: "tomorrow" }))
    assert.isFalse(reads({ ...VALUE, due: "2026-02-31" }))
    assert.isFalse(reads({ severity: "low", steps: [] }))
  })

  it("is not read when it points at a schema that is gone", () => {
    assert.isTrue(Result.isFailure(readValue(FIELDS, { ...VALUE, owner: { name: "Ana" } })))
  })

  it("leaves out what nobody described", () => {
    const read = readValue(FIELDS, { ...VALUE, more: 1 }, NAMED)
    assert.deepStrictEqual(Result.getOrThrow(read), VALUE)
  })
})

describe("its JSON Schema", () => {
  it("says the same, and brings what it points at once", () => {
    const schema = jsonSchemaOf(FIELDS, NAMED)
    assert.deepStrictEqual(fieldsOfJsonSchema(jsonSchemaOf(FIELDS)), FIELDS)
    assert.deepStrictEqual(Object.keys(schema.$defs as object), ["person"])
  })

  it("says where it cannot be read", () => {
    const read = (of: unknown) => () =>
      fieldsOfJsonSchema({ type: "object", properties: { a: { type: "array", items: of } } })
    for (const of of [
      { anyOf: [] },
      { enum: [1] },
      { $ref: "https://x" },
      { type: "null" },
      3,
      { type: "string", pattern: "a" },
      { type: "integer" },
      { enum: [] },
      { type: "object", required: ["a"] },
      { type: "string", format: "date-time" },
    ]) {
      try {
        read(of)()
        assert.fail("it was read")
      } catch (error) {
        assert.instanceOf(error, Unreadable)
        assert.strictEqual((error as Unreadable).at, "a[]")
      }
    }
  })
})
