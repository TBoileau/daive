import { assert, describe, it } from "vitest"
import { filled } from "./filled.ts"

const event = { title: "Done", data: { count: 2 } }

describe("the inputs taken from an event", () => {
  it("keep the type of what they name alone", () => {
    assert.deepStrictEqual(
      filled({ n: "{{data.count}}", text: "{{title}}: {{data.count}}" }, event),
      {
        ...{ n: 2, text: "Done: 2" },
      },
    )
  })
  it("are absent when the event does not say them", () => {
    assert.deepStrictEqual(filled({ note: "{{data.note}}", empty: null }, event), { empty: null })
  })
})
