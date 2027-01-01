import { assert, describe, it } from "vitest"
import { quotasOf } from "./quotasOf.ts"

const at = "2027-01-01T12:00:00.000Z"

describe("the limits of my plan", () => {
  it("are those Claude measured, each model once", () => {
    assert.deepStrictEqual(
      quotasOf({
        rate_limits_available: true,
        rate_limits: {
          five_hour: { utilization: 12, resets_at: at },
          seven_day: { utilization: 40, resets_at: null },
          seven_day_opus: { utilization: 60, resets_at: at },
          seven_day_sonnet: { utilization: null, resets_at: at },
          model_scoped: [{ display_name: "Opus", utilization: 61, resets_at: at }],
        },
      }),
      [
        { kind: "session", model: null, used: 12, resetsAt: Date.parse(at) },
        { kind: "week", model: null, used: 40, resetsAt: null },
        { kind: "model", model: "Opus", used: 61, resetsAt: Date.parse(at) },
      ],
    )
  })

  it("are none when they do not apply", () => {
    assert.deepStrictEqual(quotasOf({ rate_limits_available: false, rate_limits: null }), [])
  })
})
