import { describe, expect, it } from "vitest"
import { arrowPlace, moveCard, placeOf } from "./boardModel.ts"

const order = { todo: ["a", "b"], doing: ["c"], done: [] }
const columns = ["todo", "doing", "done"]

describe("moveCard", () => {
  it("moves inside a column and across", () => {
    expect(moveCard(order, "a", { column: "todo", index: 1 }).todo).toEqual(["b", "a"])
    const moved = moveCard(order, "a", { column: "doing", index: 0 })
    expect(moved).toEqual({ todo: ["b"], doing: ["a", "c"], done: [] })
  })
  it("stays inside the bounds", () => {
    expect(moveCard(order, "a", { column: "done", index: 9 }).done).toEqual(["a"])
    expect(moveCard(order, "b", { column: "todo", index: -3 }).todo).toEqual(["b", "a"])
  })
  it("leaves the order as it is for what it does not know", () => {
    expect(moveCard(order, "z", { column: "todo", index: 0 })).toBe(order)
    expect(moveCard(order, "a", { column: "nowhere", index: 0 })).toBe(order)
  })
})

describe("arrowPlace", () => {
  it("stops at the edges", () => {
    expect(arrowPlace(order, columns, "a", "ArrowUp")).toBeNull()
    expect(arrowPlace(order, columns, "b", "ArrowDown")).toBeNull()
    expect(arrowPlace(order, columns, "a", "ArrowLeft")).toBeNull()
  })
  it("keeps the height when the next column has it", () => {
    expect(arrowPlace(order, columns, "b", "ArrowRight")).toEqual({ column: "doing", index: 1 })
    expect(arrowPlace(order, columns, "c", "ArrowRight")).toEqual({ column: "done", index: 0 })
  })
  it("finds no card that is not there", () => {
    expect(placeOf(order, "z")).toBeNull()
    expect(arrowPlace(order, columns, "z", "ArrowUp")).toBeNull()
  })
})
