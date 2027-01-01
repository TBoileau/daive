import { describe, expect, it } from "vitest"
import { trackedMove, trackedOrder } from "./trackingModel.ts"

const places = [
  { key: "a", state: "done" },
  { key: "b", state: "todo" },
  { key: "c", state: "todo" },
  { key: "d", state: "todo" },
]
const said = (all: ReadonlyArray<{ readonly key: string; readonly state: string }>) =>
  all.map(({ key, state }) => `${key}:${state}`).join(" ")

describe("a tracked work", () => {
  it("moves inside a column", () => {
    expect(said(trackedMove(places, "d", { column: "todo", index: 0 }))).toBe(
      "a:done d:todo b:todo c:todo",
    )
    expect(said(trackedMove(places, "b", { column: "todo", index: 2 }))).toBe(
      "a:done c:todo d:todo b:todo",
    )
  })
  it("moves to another column", () => {
    expect(said(trackedMove(places, "c", { column: "done", index: 1 }))).toBe(
      "a:done c:done b:todo d:todo",
    )
  })
  it("keeps its turn in an empty column", () => {
    expect(said(trackedMove(places, "c", { column: "doing", index: 0 }))).toBe(
      "a:done b:todo c:doing d:todo",
    )
  })
  it("leaves the rest alone when it is not there", () => {
    expect(trackedMove(places, "z", { column: "todo", index: 0 })).toBe(places)
    expect(said(trackedOrder(places, ["d", "a", "z"]))).toBe("d:todo a:done")
  })
})
