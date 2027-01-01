import { describe, expect, it } from "vitest"
import { answered, EMPTY_ANSWER, pick } from "./conversation/answers.ts"
import { commandsFor, commandTyped, withCommand } from "./conversation/commands.ts"
import { mentionTyped, withMention } from "./conversation/mentions.ts"
import { conditionOn, isWhole } from "./filters/conditions.ts"
import {
  freeName,
  nameProblems,
  type SchemaField,
  schemaIsWhole,
  typeOfKind,
} from "./forms/schemaTypes.ts"
import { columnsFor, movedTile, roomFor } from "./layout/wallModel.ts"

const text = (name: string): SchemaField => ({ name, required: false, type: { kind: "text" } })

describe("the columns of a wall", () => {
  it("makes a square of what there is", () => {
    expect([1, 2, 3, 4, 5, 9].map((n) => columnsFor("auto", n, roomFor(2000)))).toEqual([
      1, 2, 2, 2, 3, 3,
    ])
  })
  it("never makes a tile too narrow, nor more columns than tiles", () => {
    expect(columnsFor(4, 8, roomFor(800))).toBe(2)
    expect(columnsFor(4, 2, roomFor(2000))).toBe(2)
    expect(columnsFor("auto", 4, roomFor(100))).toBe(1)
    expect(columnsFor("auto", 0, null)).toBe(1)
  })
})

describe("a tile that moves", () => {
  it("takes its new place, and stays in the wall", () => {
    expect(movedTile(["a", "b", "c"], "a", 2)).toEqual(["b", "c", "a"])
    expect(movedTile(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"])
    expect(movedTile(["a", "b"], "b", 2)).toBeNull()
    expect(movedTile(["a", "b"], "a", -1)).toBeNull()
  })
})

describe("the command being typed", () => {
  it("is only at the start of the message", () => {
    expect(commandTyped("/rev", 4)).toBe("rev")
    expect(commandTyped("/review main", 12)).toBeNull()
    expect(commandTyped("see /rev", 8)).toBeNull()
  })
  it("offers what starts with it first", () => {
    const all = [{ name: "code-review" }, { name: "review" }, { name: "plan" }]
    expect(commandsFor(all, "Rev").map((one) => one.name)).toEqual(["review", "code-review"])
    const longer = [{ name: "review-all" }, { name: "review" }]
    expect(commandsFor(longer, "review")[0]?.name).toBe("review")
  })
  it("keeps what follows it", () => {
    expect(withCommand("/rev main", "review")).toBe("/review main")
    expect(withCommand("/", "review")).toBe("/review ")
    expect(withCommand("/rev\nsecond line", "review")).toBe("/review \nsecond line")
  })
})

describe("the reference being typed", () => {
  const pick = (value: string, caret: number, text: string, more = false) => {
    const mention = mentionTyped(value, caret)
    return mention && withMention(value, mention, { text, more })
  }
  it("starts a word, anywhere in the sentence", () => {
    expect(mentionTyped("see @agent/re", 13)).toEqual({
      start: 4,
      typed: "agent/re",
      quoted: false,
    })
    expect(mentionTyped("(@", 2)).toMatchObject({ start: 1, typed: "" })
    expect(mentionTyped("ana@example.com", 15)).toBeNull()
    expect(mentionTyped("@agent/review now", 17)).toBeNull()
    expect(mentionTyped('@"my notes/a', 12)).toEqual({
      start: 0,
      typed: "my notes/a",
      quoted: true,
    })
  })
  it("is replaced whole, and the sentence goes on after it", () => {
    expect(pick("see @ag today", 7, "agent/review")).toEqual({
      value: "see @agent/review today",
      caret: 18,
    })
    expect(pick("see @ag", 7, "agent/", true)).toEqual({ value: "see @agent/", caret: 11 })
  })
  it("leaves what closes the sentence around it, and what follows a quote", () => {
    expect(pick("(see @ag), then", 8, "agent/review")?.value).toBe("(see @agent/review), then")
    expect(pick('use @"my and say "hello"', 8, "my notes/a.md")?.value).toBe(
      'use @"my notes/a.md" and say "hello"',
    )
    expect(pick("see @src/ap.ts today", 11, "src/app.ts")?.value).toBe("see @src/app.ts today")
  })
  it("is between quotes when it has spaces, closed once it leads no further", () => {
    expect(pick("@my", 3, "my notes/", true)).toEqual({ value: '@"my notes/', caret: 11 })
    expect(pick('@"my notes/', 11, "my notes/a.md")?.value).toBe('@"my notes/a.md" ')
  })
})

describe("an answer", () => {
  it("replaces the other, unless several are asked", () => {
    const one = pick({ picked: ["a"], other: "words" }, "b", false)
    expect(one).toEqual({ picked: ["b"], other: "" })
    expect(pick(one, "a", true).picked).toEqual(["b", "a"])
    expect(pick(one, "b", true).picked).toEqual([])
  })
  it("is given by a pick or by words", () => {
    expect(answered(undefined)).toBe(false)
    expect(answered({ ...EMPTY_ANSWER, other: "  " })).toBe(false)
    expect(answered({ ...EMPTY_ANSWER, other: "x" })).toBe(true)
  })
})

describe("a condition", () => {
  it("says nothing until it has a value", () => {
    const title = conditionOn({ name: "title", label: "Title", type: "text" })
    expect(isWhole(title)).toBe(false)
    expect(isWhole({ ...title, values: ["x"] })).toBe(true)
    expect(isWhole({ ...title, operator: "empty" })).toBe(true)
    expect(isWhole(conditionOn({ name: "on", label: "On", type: "boolean" }))).toBe(true)
  })
})

describe("a schema", () => {
  it("says what is wrong with each name", () => {
    expect(
      nameProblems([text(""), text("a b"), text("constructor"), text("a"), text("a")]),
    ).toEqual(["missing", "invalid", "invalid", null, "twice"])
  })
  it("is whole once nothing is missing at any depth", () => {
    const within = (type: SchemaField["type"]) => schemaIsWhole([{ ...text("a"), type }])
    expect(within({ kind: "choice", options: [] })).toBe(false)
    expect(within({ kind: "list", of: { kind: "ref", to: "" } })).toBe(false)
    expect(within({ kind: "object", fields: [text("")] })).toBe(false)
    expect(within({ kind: "list", of: { kind: "choice", options: ["x"] } })).toBe(true)
    expect(within({ kind: "list", of: { kind: "list", of: { kind: "text" } } })).toBe(false)
    const deep = (n: number): SchemaField["type"] =>
      n === 0 ? { kind: "text" } : { kind: "object", fields: [{ ...text("a"), type: deep(n - 1) }] }
    expect([3, 4].map((n) => within(deep(n)))).toEqual([true, false])
  })
  it("keeps the fields of an object made a list, and back", () => {
    const object = { kind: "object", fields: [text("a")] } as const
    const list = typeOfKind("list", object)
    expect(list).toEqual({ kind: "list", of: object })
    expect(typeOfKind("object", list)).toEqual(object)
  })
  it("finds a free name", () => {
    expect(freeName([text("field"), text("field2")], "field")).toBe("field3")
  })
})
