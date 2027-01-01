import { assert, describe, it } from "vitest"
import { isLiteral, isTextKey, literal, t } from "./Text.ts"

describe("Text", () => {
  it("is plain JSON with no tag", () => {
    assert.deepStrictEqual(t("a.b"), { key: "a.b" })
    assert.deepStrictEqual(literal("x"), { literal: "x" })
  })

  it("leaves out params when there are none", () => {
    assert.isFalse("params" in t("a.b"))
    assert.isTrue(isTextKey(t("a.b")))
    assert.isTrue(isLiteral(literal("x")))
    assert.isFalse(isLiteral(t("a.b")))
  })
})
