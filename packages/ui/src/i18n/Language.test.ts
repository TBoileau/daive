import { assert, describe, it } from "vitest"
import { detectLanguage } from "./Language.ts"

describe("detectLanguage", () => {
  it("takes English for an English locale", () => {
    assert.strictEqual(detectLanguage(["en-GB", "en-US"]), "en")
    assert.strictEqual(detectLanguage(["EN"]), "en")
  })

  it("takes English for the languages Daive does not speak", () => {
    assert.strictEqual(detectLanguage(["fr-FR", "de-DE"]), "en")
    assert.strictEqual(detectLanguage(["de-DE", "es"]), "en")
  })

  it("falls back to English", () => {
    assert.strictEqual(detectLanguage([]), "en")
    assert.strictEqual(detectLanguage([""]), "en")
  })
})
