import { assert, describe, it } from "vitest"
import type { Issue } from "../shared/issue.ts"
import { type Filters, filtered } from "./filters.ts"

const issue = (key: string, over: Partial<Issue>): Issue => ({
  id: `acme:${key}`,
  source: "acme",
  target: "acme:api",
  key,
  title: "Title",
  body: "",
  state: { id: "todo", name: "Todo", type: "todo" },
  priority: 0,
  assignee: null,
  mine: false,
  labels: [],
  url: null,
  createdAt: 0,
  updatedAt: 0,
  extras: [],
  ...over,
})

const all = [
  issue("A-1", { title: "Sign in fails", labels: ["bug"], mine: true }),
  issue("A-2", { source: "notes" }),
  issue("A-3", { mine: true, state: { id: "done", name: "Done", type: "done" } }),
]
const keys = (over: Partial<Filters>) =>
  filtered(all, { show: "open", view: "list", source: "", search: "", ...over }).map(
    ({ key }) => key,
  )

describe("what the list shows", () => {
  it("is what is open, mine, or everything", () => {
    assert.deepStrictEqual(keys({}), ["A-1", "A-2"])
    assert.deepStrictEqual(keys({ show: "mine" }), ["A-1"])
    assert.deepStrictEqual(keys({ show: "all" }), ["A-1", "A-2", "A-3"])
  })

  it("is what matches every word, in one source or all", () => {
    assert.deepStrictEqual(keys({ search: "BUG sign" }), ["A-1"])
    assert.deepStrictEqual(keys({ search: "bug nope" }), [])
    assert.deepStrictEqual(keys({ source: "notes" }), ["A-2"])
  })
})
