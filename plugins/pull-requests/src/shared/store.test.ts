import { itemsIn } from "@daive/sdk/work"
import { assert, describe, it } from "vitest"
import { pull } from "../testing/pull.ts"
import { standingIn } from "./rules.ts"
import { pullsStore } from "./store.ts"

const all = standingIn([
  pull("low", { mine: true }),
  pull("top", { base: "low", mine: true }),
  pull("asked", { review: "required", reviewAsked: true, reviewers: ["me", "grace"] }),
  pull("grace", { review: "required", reviewers: ["grace"] }),
  pull("over", { state: "merged" }),
])
const seen = (view: string) =>
  itemsIn(
    pullsStore,
    all,
    pullsStore.views.find(({ id }) => id === `pull-requests.${view}`)?.conditions ??
      assert.fail(view),
    0,
  ).map(({ title }) => title)

describe("the store of pull requests", () => {
  it("comes with what is open, what waits for me, and the reviews asked of me", () => {
    assert.deepStrictEqual(seen("open"), ["low", "top", "asked", "grace"])
    assert.deepStrictEqual(seen("waiting"), ["low", "asked"])
    assert.deepStrictEqual(seen("review"), ["asked"])
    assert.lengthOf(seen("all"), 5)
  })

  it("knows a pull request by who reviews it and where it stands in its stack", () => {
    const of = (field: string, value: string) =>
      itemsIn(pullsStore, all, [{ field, operator: "is", values: [value] }], 0).map(
        ({ title }) => title,
      )
    assert.deepStrictEqual(of("reviewers", "grace"), ["asked", "grace"])
    assert.deepStrictEqual(of("stage", "stacked"), ["top"])
  })
})
