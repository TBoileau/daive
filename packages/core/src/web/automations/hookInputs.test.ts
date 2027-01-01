import { literal } from "@daive/sdk/i18n"
import { assert, describe, it } from "vitest"
import { takenBy } from "../../shared/taken.ts"
import { pathsOf, taking } from "./hookInputs.ts"

describe("what a hook takes from its event", () => {
  it("is told apart from what I write", () => {
    assert.strictEqual(takenBy(taking("data.author")), "data.author")
    assert.strictEqual(takenBy("{{ title }}"), "title")
    assert.isNull(takenBy("About {{title}}"))
    assert.isNull(takenBy(3))
    assert.isNull(takenBy(undefined))
  })

  it("is what the event carries, never the fields of its item", () => {
    const fields = [{ name: "env", label: literal("Env"), type: "text" as const }]
    const type = { type: "custom.deployed", title: literal("Deployed"), fields }
    assert.deepStrictEqual(pathsOf({ ...type, store: null }), ["title", "href", "data.env"])
    assert.deepStrictEqual(pathsOf({ ...type, store: "issues.issues" }), ["title", "href"])
  })
})
