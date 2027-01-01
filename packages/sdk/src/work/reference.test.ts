import { assert, describe, it } from "vitest"
import { type Reference, referencesIn, searchReferences, writtenAs } from "./reference.ts"

describe("a reference in a text", () => {
  const found = (text: string) => referencesIn(text).map(({ prefix, id }) => [prefix, id])

  it("is found with what it points at, and where", () => {
    const text = "Look at @issue/DAIVE-25, then @store/contacts/12."
    assert.deepEqual(found(text), [
      ["issue", "DAIVE-25"],
      ["store", "contacts/12"],
    ])
    assert.deepEqual(
      referencesIn(text).map(({ from, to }) => text.slice(from, to)),
      ["@issue/DAIVE-25", "@store/contacts/12"],
    )
  })

  it("is not in an address, a package or a folder", () => {
    for (const text of [
      "me@agent/x",
      "https://a.b/@issue/1",
      "@./agent/review",
      "@agent/",
      "@A/b",
    ]) {
      assert.deepEqual(found(text), [], text)
    }
  })

  it("comes back as it was, whatever its id", () => {
    for (const id of ["DAIVE-25", "acme/api#12", "a b", "end.", "é (100%)", "it's", "l’un…"]) {
      assert.deepEqual(found(`See ${writtenAs({ prefix: "pr", id })}, please.`), [["pr", id]])
    }
  })

  it("ends where the sentence does, as it is typed on a Mac too", () => {
    for (const text of [
      "@issue/A-1…",
      "“@issue/A-1”",
      "«@issue/A-1»",
      "~~@issue/A-1~~",
      "@issue/A-1!",
    ]) {
      assert.deepEqual(found(text), [["issue", "A-1"]], text)
    }
  })

  it("is read though its id is not well written", () => {
    assert.deepEqual(found("@pr/50%"), [["pr", "50%"]])
  })
})

it("searches the ones that start with what is typed first", () => {
  const one = (id: string, title: string): Reference => ({
    ...{ prefix: "issue", id, title, detail: null, state: null, icon: null, tint: null },
    href: `/issues/${id}`,
  })
  const all = [one("A-1", "The cart is slow"), one("A-2", "Slow cart"), one("A-3", "Login")]
  const search = (typed: string, most = 10) =>
    searchReferences(all, typed, most).map(({ id }) => id)
  assert.deepEqual(search("slow"), ["A-2", "A-1"])
  assert.deepEqual(search("cart slow"), ["A-1", "A-2"])
  assert.deepEqual(search("a-3"), ["A-3"])
  assert.deepEqual(search(""), ["A-1", "A-2", "A-3"])
  assert.deepEqual(search("", 1), ["A-1"])
  const whole = searchReferences(
    [...all, { ...one("A-4", "Cart"), whole: "linear:4" }],
    "linear:4",
    10,
  )
  assert.deepEqual(
    whole.map(({ id }) => id),
    ["A-4"],
  )
})
