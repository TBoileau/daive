import { assert, describe, it } from "vitest"
import type { QuotaWindow } from "../../shared/quotas.ts"
import { drawnOf, elapsedOf, reachedAt } from "./quotas.ts"

const HOUR = 60 * 60 * 1000
const NOW = Date.UTC(2026, 0, 31, 12)
const session = (used: number, left: number | null): QuotaWindow => ({
  ...{ kind: "session", model: null, used },
  resetsAt: left === null ? null : NOW + left * HOUR,
})

describe("the limits of the plan", () => {
  it("draw the week, or the one closest to its end", () => {
    const week: QuotaWindow = { kind: "week", model: null, used: 10, resetsAt: null }
    assert.strictEqual(drawnOf([session(90, 1), week]), week)
    assert.strictEqual(drawnOf([session(20, 1), session(90, 1)])?.used, 90)
    assert.isUndefined(drawnOf([]))
  })

  it("say how far their time has gone", () => {
    assert.strictEqual(elapsedOf(session(0, 5), NOW), 0)
    assert.strictEqual(elapsedOf(session(0, 2.5), NOW), 0.5)
    assert.strictEqual(elapsedOf(session(0, -1), NOW), 1)
    assert.isUndefined(elapsedOf(session(0, null), NOW))
  })

  it("say where the pace leads, only when it ends before its time", () => {
    // 80% in 2.5 hours: the rest goes in 37.5 minutes.
    assert.strictEqual(reachedAt(session(80, 2.5), NOW), NOW + 0.625 * HOUR)
    assert.isNull(reachedAt(session(40, 2.5), NOW))
    assert.isNull(reachedAt(session(5, 4.9), NOW))
    assert.isNull(reachedAt(session(100, 2.5), NOW))
  })
})
