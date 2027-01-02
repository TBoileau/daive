import { readValue } from "@daive/sdk/schema"
import { Result } from "effect"
import { assert, it } from "vitest"
import { fill, unknownName } from "./fill.ts"
import { STARTS } from "./starters.ts"

it("starts from templates whose example is what they take", () => {
  for (const { kind, catalog, fields, example, source } of Object.values(STARTS)) {
    assert.isTrue(Result.isSuccess(readValue(fields, example)))
    if (kind !== "text" || catalog !== null) continue
    assert.isNull(unknownName(source, fields, {}))
    assert.isNotEmpty(fill(source, example))
  }
})
