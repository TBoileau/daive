import type { TemplateInfo } from "@daive/sdk/plugin"
import { chosenIn, filledBy } from "@daive/sdk/work"
import { assert, describe, it } from "vitest"
import { HOME_PAGE, ORCHESTRATOR_PAGE } from "../../shared/spaces.ts"
import { entriesOf } from "./menu.ts"

const label = { literal: "" }
const info: Pick<TemplateInfo, "inputs"> = {
  inputs: {
    milestone: { kind: "value", store: "issues", field: "milestone", label },
    note: { kind: "reference", of: "note", label, once: true },
    mine: { kind: "reference", of: "run", label, optional: true },
    other: { kind: "reference", of: "issue", label, optional: true },
  },
}
const about = [
  {
    store: "issues",
    conditions: [{ field: "milestone", operator: "is" as const, values: ["Beta"] }],
  },
]

describe("what a space gives a template", () => {
  it("is what it is about, then what I answered, and the rest is asked", () => {
    assert.deepStrictEqual(filledBy({ id: "beta", about, answers: {} }, info, {}), {
      given: { milestone: "Beta" },
      missing: ["note"],
    })
    // The answer to what is asked for one template alone is not that of another.
    const answers = { "reference note": "7", "reference run": "3" }
    assert.deepStrictEqual(filledBy({ id: "beta", about, answers }, info, {}), {
      given: { milestone: "Beta", note: "7" },
      missing: [],
    })
  })

  it("leaves what I chose for this place alone", () => {
    const { given } = filledBy({ id: "beta", about, answers: {} }, info, {
      milestone: "Later",
      note: "1",
    })
    assert.deepStrictEqual(given, { milestone: "Later", note: "1" })
    const said = { id: "beta", about, answers: {} }
    const values = { milestone: "Beta", note: "1" }
    assert.deepStrictEqual(chosenIn(said, info, values), { note: "1" })
  })
})

describe("the menu of a space", () => {
  it("has its pages and those of Daive in its order, without what is not there", () => {
    const pages = [{ id: "plan", name: "Plan", icon: "map", whole: null, templates: [] }]
    const menu = ["/issues", "plan", HOME_PAGE, "gone", "/gone", ORCHESTRATOR_PAGE]
    assert.deepStrictEqual(
      entriesOf({ id: "beta", menu, pages }, [{ href: "/issues" }, { href: "/runs" }]).map(
        ({ href }) => href,
      ),
      ["/issues", "/spaces/beta/plan", "/spaces/beta", "/spaces/beta/orchestrator"],
    )
  })
})
