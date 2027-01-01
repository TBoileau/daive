import { assert, describe, it } from "vitest"
import { pull } from "../testing/pull.ts"
import { askOf, blocksOf, stackOf, stageOf } from "./rules.ts"

const failed = { name: "test", state: "failed", url: null } as const
const pending = { name: "test", state: "pending", url: null } as const

describe("where a pull request stands", () => {
  it("is ready once nothing blocks it", () => {
    assert.deepStrictEqual(blocksOf(pull("a"), []), [])
    assert.strictEqual(stageOf(pull("a"), []), "ready")
  })

  it("is for its author to fix before anyone reviews it", () => {
    const red = pull("a", { checks: [failed], review: "required" })
    assert.deepStrictEqual(blocksOf(red, []), ["checksFailed", "reviewMissing"])
    assert.strictEqual(stageOf(red, []), "toFix")
    assert.strictEqual(stageOf(pull("a", { openThreads: 1 }), []), "toFix")
    assert.strictEqual(stageOf(pull("a", { review: "changes" }), []), "toFix")
  })

  it("waits for its review, then for its checks", () => {
    const both = pull("a", { checks: [pending], review: "required" })
    assert.strictEqual(stageOf(both, []), "inReview")
    assert.strictEqual(stageOf({ ...both, review: "approved" }, []), "checking")
    assert.strictEqual(stageOf(pull("a", { conflicts: null }), []), "checking")
  })

  it("is over, or not to look at yet, whatever else it says", () => {
    assert.strictEqual(stageOf(pull("a", { state: "merged", checks: [failed] }), []), "merged")
    assert.strictEqual(stageOf(pull("a", { draft: true, checks: [failed] }), []), "draft")
  })
})

describe("a stack", () => {
  const low = pull("low")
  const mid = pull("mid", { base: "low" })
  const top = pull("top", { base: "mid" })
  const other = pull("other", { base: "mid", place: "acme:web" })
  const all = [top, other, low, mid]

  it("is found from any of its pull requests, the lowest first", () => {
    for (const one of [low, mid, top]) assert.deepStrictEqual(stackOf(one, all), [low, mid, top])
    assert.deepStrictEqual(stackOf(other, all), [other])
  })

  it("is merged from the lowest", () => {
    assert.deepStrictEqual(blocksOf(low, all), [])
    assert.deepStrictEqual(blocksOf(mid, all), ["notLowest"])
    assert.strictEqual(stageOf(mid, all), "stacked")
    assert.deepStrictEqual(blocksOf(mid, [mid, { ...low, state: "merged" }]), [])
  })

  it("leaves out a branch of a fork that has the name of ours", () => {
    const fork = pull("main", { fork: true })
    assert.deepStrictEqual(stackOf(low, [fork, ...all]), [low, mid, top])
  })

  it("ends, even when two branches are the base of each other", () => {
    const a = pull("a", { base: "b" })
    const b = pull("b", { base: "a" })
    assert.lengthOf(stackOf(a, [a, b]), 2)
  })
})

describe("what waits for me", () => {
  it("is a review asked of me, a red one of mine, and one of mine I can merge", () => {
    assert.strictEqual(askOf(pull("a", { mine: false, reviewAsked: true }), []), "review")
    assert.strictEqual(askOf(pull("a", { mine: true, checks: [failed] }), []), "fix")
    assert.strictEqual(askOf(pull("a", { mine: true }), []), "merge")
  })

  it("is nothing when the next move is not mine", () => {
    assert.isNull(askOf(pull("a", { mine: false }), []))
    assert.isNull(askOf(pull("a", { mine: false, reviewAsked: true, draft: true }), []))
    assert.isNull(askOf(pull("a", { mine: true, review: "required" }), []))
    assert.isNull(askOf(pull("top", { mine: true, base: "low" }), [pull("low")]))
  })
})
