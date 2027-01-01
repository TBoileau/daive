import { assert, describe, it } from "vitest"
import { endOfCode } from "./endOfCode.ts"

describe("the code a comment is about", () => {
  it("is the end of its patch", () => {
    const lines = Array.from({ length: 12 }, (_, index) => `+line ${index + 1}`)
    // A service cuts the patch at the line: its header still announces all of it.
    const shown = endOfCode(["@@ -3,2 +3,40 @@ const a", " before", ...lines, "-gone"].join("\n"))
    assert.strictEqual(shown?.lines.length, 10)
    assert.deepInclude(shown?.lines.at(-1), { kind: "removed", oldLine: 4 })
    assert.deepInclude(shown?.lines.at(-2), { text: "line 12", newLine: 15 })
  })
  it("is nothing when its source does not give it", () => {
    assert.isNull(endOfCode(undefined))
    assert.isNull(endOfCode(""))
  })
})
