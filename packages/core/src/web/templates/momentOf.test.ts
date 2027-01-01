import { assert, describe, it } from "vitest"
import { linkIn, momentOf } from "./momentOf.ts"

describe("what I type in a template", () => {
  it("is a day of this computer, with an hour or not", () => {
    assert.strictEqual(momentOf("2026-12-31"), new Date(2026, 11, 31).getTime())
    assert.strictEqual(momentOf("2026-12-31T18:30"), new Date(2026, 11, 31, 18, 30).getTime())
    assert.isNull(momentOf("soon"))
    assert.isNull(momentOf(""))
  })
  it("is a link by its title, or by its address alone", () => {
    assert.deepStrictEqual(linkIn(" My staging  https://a.example "), {
      title: "My staging",
      href: "https://a.example",
    })
    assert.strictEqual(linkIn("Staging\thttps://a.example").href, "https://a.example")
    assert.deepStrictEqual(linkIn("/issues"), { title: "/issues", href: "/issues" })
  })
})
