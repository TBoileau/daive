import { fieldsOf, itemsIn } from "@daive/sdk/work"
import { assert, describe, it } from "vitest"
import type { Issue } from "../shared/issue.ts"
import { issuesStore } from "../shared/store.ts"
import { progressOf, searched, statesIn } from "./filters.ts"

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
  issue("A-2", { source: "notes", target: "notes:notes", project: "Spring" }),
  issue("A-3", { mine: true, state: { id: "done", name: "Done", type: "done" } }),
]
const keys = (issues: ReadonlyArray<Issue>) => issues.map(({ key }) => key)
const conditionsOf = (view: string) =>
  issuesStore.views.find(({ id }) => id === view)?.conditions ?? assert.fail(view)
const seen = (view: string) => keys(itemsIn(issuesStore, all, conditionsOf(view), 0))

describe("the store of issues", () => {
  it("comes with what is open, mine, and everything", () => {
    assert.deepStrictEqual(seen("issues.open"), ["A-1", "A-2"])
    assert.deepStrictEqual(seen("issues.mine"), ["A-1"])
    assert.deepStrictEqual(seen("issues.all"), ["A-1", "A-2", "A-3"])
  })

  it("is filtered by what its issues hold", () => {
    const options = (name: string) =>
      fieldsOf(issuesStore, all)
        .find((field) => field.name === name)
        ?.options?.map(({ value }) => value)
    assert.deepStrictEqual(options("place"), ["api"])
    assert.deepStrictEqual(options("project"), ["Spring"])
    const inProject = [{ field: "project", operator: "is", values: ["Spring"] }] as const
    assert.deepStrictEqual(keys(itemsIn(issuesStore, all, inProject, 0)), ["A-2"])
  })
})

describe("the page of the issues", () => {
  it("finds those that have every word", () => {
    assert.deepStrictEqual(keys(searched(all, "BUG sign")), ["A-1"])
    assert.deepStrictEqual(keys(searched(all, "bug nope")), [])
  })

  it("has a column for each state the view lets through", () => {
    assert.deepStrictEqual(statesIn(conditionsOf("issues.open")), ["backlog", "todo", "started"])
    assert.lengthOf(statesIn([]), 5)
  })
})

describe("how far issues are", () => {
  const some = [
    issue("B-1", {
      project: "Spring",
      milestone: "Beta",
      state: { id: "d", name: "D", type: "done" },
    }),
    issue("B-2", {
      project: "Spring",
      milestone: "Beta",
      state: { id: "s", name: "S", type: "started" },
    }),
    issue("B-3", { project: "Spring", milestone: "Launch" }),
    issue("B-4", { project: "Spring", state: { id: "c", name: "C", type: "canceled" } }),
    issue("B-5", {}),
  ]
  it("counts those of a project or of a milestone, and not what was canceled", () => {
    const of = (project: string | null, milestone: string | null) =>
      progressOf(some, { project, milestone })
    assert.deepStrictEqual(of("Spring", null), { all: 3, done: 1, started: 1, left: 1 })
    assert.deepStrictEqual(of("Spring", "Beta"), { all: 2, done: 1, started: 1, left: 0 })
    assert.strictEqual(of(null, null).all, 4)
    assert.strictEqual(of("Autumn", null).all, 0)
  })
})
