import type { DescribedPart, DescribedSensitivity } from "@daive/ui/types"
import { Schema } from "effect"
import { assert, describe, expectTypeOf, it } from "vitest"
import { ButtonLook } from "./look.ts"
import { PageContext, type PageContextPart } from "./PageContext.ts"
import { classified, type Sensitivity, sensitivityOf } from "./Sensitivity.ts"

describe("the contracts of the interface", () => {
  it("describe a page with the very shapes the UI kit gives its port", () => {
    expectTypeOf<DescribedSensitivity>().toEqualTypeOf<Sensitivity>()
    expectTypeOf<DescribedPart>().toExtend<PageContextPart>()
    expectTypeOf<PageContextPart>().toExtend<DescribedPart>()
  })

  it("keep the class of a field on its schema", () => {
    const Title = Schema.String.pipe(classified("written"))
    assert.strictEqual(sensitivityOf(Title), "written")
    assert.strictEqual(sensitivityOf(Schema.String), undefined)
    const { path, route, title } = PageContext.fields
    assert.deepStrictEqual(
      [sensitivityOf(path), sensitivityOf(route), sensitivityOf(title)],
      ["reference", "technical", "written"],
    )
  })

  it("read a button look by names, unknown ones included", () => {
    const decode = Schema.decodeUnknownSync(ButtonLook)
    assert.deepStrictEqual(decode({ color: "a color of tomorrow", label: { literal: "Go" } }), {
      color: "a color of tomorrow",
      label: { literal: "Go" },
    })
    assert.throws(() => decode({ display: "none" }))
  })
})
