import { isLiteral, isTextKey, literal, t, type Text as UiText } from "@daive/ui/i18n"
import { Schema } from "effect"
import { assert, describe, expectTypeOf, it } from "vitest"
import { Text } from "./Text.ts"

const decode = Schema.decodeUnknownSync(Text)
const encode = Schema.encodeSync(Text)
const roundTrip = (text: Text) => decode(JSON.parse(JSON.stringify(encode(text))))

describe("Text", () => {
  it("has the UI kit's own type, decoded and encoded", () => {
    expectTypeOf<typeof Text.Type>().toEqualTypeOf<UiText>()
    expectTypeOf<typeof Text.Encoded>().toEqualTypeOf<UiText>()
  })

  it("goes through JSON and the schema unchanged", () => {
    const texts: ReadonlyArray<Text> = [
      t("core.sessions.title"),
      t("core.sessions.unknown", { id: "s_1", count: 3 }),
      literal("fix-login-redirect"),
    ]
    for (const text of texts) assert.deepStrictEqual(roundTrip(text), text)
  })

  it("nests a Text inside the parameters of another", () => {
    const text = t("core.sources.readFailed", {
      source: "team/api!42",
      reason: t("core.platform.timeout", { seconds: 30, detail: literal("ETIMEDOUT") }),
    })
    assert.deepStrictEqual(roundTrip(text), text)
    assert.deepStrictEqual(decode({ key: "a.b", params: { reason: { literal: "x" } } }), {
      key: "a.b",
      params: { reason: { literal: "x" } },
    })
  })

  it("is plain JSON with no tag", () => {
    assert.deepStrictEqual(encode(t("a.b")), { key: "a.b" })
    assert.deepStrictEqual(encode(literal("x")), { literal: "x" })
  })

  it("refuses what is not a Text", () => {
    for (const bad of [
      "a sentence",
      {},
      { key: 1 },
      { literal: null },
      { key: "a.b", params: { flag: true } },
      { key: "a.b", params: { reason: { key: 2 } } },
    ])
      assert.throws(() => decode(bad))
  })

  it("leaves out params when there are none", () => {
    assert.isFalse("params" in t("a.b"))
    assert.isTrue(isTextKey(t("a.b")))
    assert.isTrue(isLiteral(literal("x")))
    assert.isFalse(isLiteral(t("a.b")))
  })
})
