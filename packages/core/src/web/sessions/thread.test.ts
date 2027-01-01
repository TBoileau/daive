import { assert, describe, it } from "vitest"
import type { ThreadEntry } from "../../shared/sessions.ts"
import { followed, goesOn, NOTHING_YET, turnsOf } from "./thread.ts"

const me = (id: string): ThreadEntry => ({ kind: "me", id, at: null, text: id, images: 0 })
const claude = (id: string, text = id, writing = false): ThreadEntry => ({
  ...{ kind: "claude", id, at: null, text, writing },
})

describe("what a page knows of a conversation", () => {
  it("replaces what goes on, and adds what is new", () => {
    const heard = [claude("a", "He", true), claude("a", "Hello"), me("b")]
    const { entries } = heard.reduce(
      (known, entry) => followed(known, { type: "entry", entry }),
      NOTHING_YET,
    )
    assert.deepStrictEqual(entries, [claude("a", "Hello"), me("b")])
  })

  it("starts again from a thread heard whole, after a lost connection", () => {
    const known = followed(NOTHING_YET, { type: "thread", entries: [me("a")] })
    assert.deepStrictEqual(followed(known, { type: "thread", entries: [me("b")] }).entries, [
      me("b"),
    ])
    assert.strictEqual(followed(known, { type: "show", href: "/" }), known)
  })

  it("gathers what Claude does in one turn, and nothing else", () => {
    const turns = turnsOf([me("a"), me("b"), claude("c"), claude("d"), me("e")])
    assert.deepStrictEqual(
      turns.map(({ from, entries }) => [from, entries.length]),
      [
        ["me", 1],
        ["me", 1],
        ["claude", 2],
        ["me", 1],
      ],
    )
  })

  it("shows that it goes on", () => {
    assert.isTrue(goesOn(claude("a", "", true)))
    assert.isFalse(goesOn(claude("a")))
    assert.isFalse(goesOn(undefined))
  })
})
