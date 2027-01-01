import { itemsIn } from "@daive/sdk/work"
import { assert, describe, it } from "vitest"
import { checkerOf, type OwnStore, patched, titleAfter, titleOf } from "./item.ts"
import { FITS, storeOf } from "./store.ts"

const contacts: OwnStore = {
  ...{ name: "Contacts", one: "Contact", icon: "users", title: "name" },
  fields: [
    { name: "name", required: true, type: { kind: "text" } },
    { name: "age", required: false, type: { kind: "number" } },
    { name: "status", required: false, type: { kind: "choice", options: ["lead", "won"] } },
    { name: "met", required: false, type: { kind: "date" } },
    { name: "tags", required: false, type: { kind: "list", of: { kind: "text" } } },
    { name: "vip", required: false, type: { kind: "boolean" } },
  ],
}

describe("an item and the fields of its store", () => {
  it("says what does not fit, and what no field describes", () => {
    const check = checkerOf(contacts.fields, {})
    assert.deepStrictEqual(check({ name: "Ada", age: 36 }), { problems: [], leftovers: [] })
    assert.deepStrictEqual(check({ age: "36", phone: "06" }), {
      problems: [
        { field: "name", expected: null, held: "" },
        { field: "age", expected: "Expected number", held: "“36”" },
      ],
      leftovers: ["phone"],
    })
  })

  it("is called by its title field, which follows it when it is renamed", () => {
    assert.strictEqual(titleOf(contacts, { name: "Ada" }, "#1"), "Ada")
    assert.strictEqual(titleOf(contacts, {}, "#1"), "#1")
    const [first, ...others] = contacts.fields
    assert.isDefined(first)
    if (first === undefined) return
    assert.strictEqual(
      titleAfter(contacts, [{ ...first, name: "fullName" }, ...others]),
      "fullName",
    )
    assert.strictEqual(titleAfter(contacts, others), "age")
  })

  it("keeps what a change does not name, and empties with null", () => {
    assert.deepStrictEqual(patched({ a: 1, b: 2 }, { b: null, c: 3 }), { a: 1, c: 3 })
  })
})

it("filters by each field, as its type says", () => {
  const store = storeOf("contacts", contacts)
  const now = Date.parse("2026-02-01")
  const itemOf = (id: string, values: object) => ({
    ...{ id, version: 1, title: id, createdAt: now, updatedAt: now },
    ...{ values: { ...values }, problems: [], leftovers: id === "2" ? ["phone"] : [] },
  })
  const items = [
    itemOf("1", { age: 36, status: "lead", met: "2026-01-31", tags: ["math"], vip: true }),
    itemOf("2", { age: 20, met: "2025-01-31", tags: ["sea"] }),
  ]
  const only = (field: string, operator: "is" | "over" | "within" | "empty", ...values: string[]) =>
    itemsIn(store, items, [{ field, operator, values }], now).map(({ id }) => id)
  assert.deepStrictEqual(only("age", "over", "30"), ["1"])
  assert.deepStrictEqual(only("status", "is", "lead"), ["1"])
  assert.deepStrictEqual(only("met", "within", "7"), ["1"])
  assert.deepStrictEqual(only("tags", "is", "sea"), ["2"])
  assert.deepStrictEqual(only("vip", "is", "true"), ["1"])
  assert.deepStrictEqual(only("status", "empty"), ["2"])
  assert.deepStrictEqual(only(FITS, "is", "false"), ["2"])
})
