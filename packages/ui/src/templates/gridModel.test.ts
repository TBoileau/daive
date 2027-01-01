import { describe, expect, it } from "vitest"
import {
  added,
  type GridPlace,
  inReadingOrder,
  moved,
  resized,
  sameGrid,
  settled,
  stepped,
  swapped,
} from "./gridModel.ts"

const at = (id: string, x: number, y: number, w: number, h: number): GridPlace => ({
  ...{ id, x, y, w, h },
})
const placeOf = (places: ReadonlyArray<GridPlace>, id: string) => {
  const { x, y, w, h } = places.find((one) => one.id === id) ?? at(id, -1, -1, -1, -1)
  return [x, y, w, h]
}
const coverless = (places: ReadonlyArray<GridPlace>) =>
  places.every((a, i) =>
    places.every(
      (b, j) =>
        i >= j || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
    ),
  )

const GRID = [at("a", 0, 0, 6, 2), at("b", 6, 0, 6, 4), at("c", 0, 2, 6, 3), at("d", 0, 5, 12, 2)]

describe("a grid of templates", () => {
  it("makes right what was written by hand", () => {
    const places = settled([at("a", 9, 3, 6, 2), at("b", 9, 3, 2, 0), at("c", -1, 40, 99, 1.4)])
    expect(placeOf(places, "a")).toEqual([6, 0, 6, 2])
    expect(placeOf(places, "b")).toEqual([9, 2, 2, 1])
    expect(placeOf(places, "c")).toEqual([0, 3, 12, 1])
    expect(coverless(places)).toBe(true)
  })

  it("keeps the smallest a template is read at", () => {
    const least = { w: 4, h: 3 }
    expect(
      placeOf(
        settled([at("a", 11, 0, 1, 1)], () => least),
        "a",
      ),
    ).toEqual([8, 0, 4, 3])
    expect(placeOf(resized(GRID, "a", { w: 1, h: 1 }, least), "a")).toEqual([0, 0, 4, 3])
  })

  it("changes places with the one above and the one below", () => {
    const up = stepped(GRID, "c", "up")
    expect([placeOf(up, "c"), placeOf(up, "a")]).toEqual([
      [0, 0, 6, 3],
      [0, 3, 6, 2],
    ])
    const down = stepped(GRID, "a", "down")
    expect(placeOf(down, "a")).toEqual([0, 3, 6, 2])
    expect(stepped(GRID, "a", "up")).toBe(GRID)
    expect(stepped(GRID, "d", "down")).toBe(GRID)
  })

  it("pushes what is in the way, and never covers it", () => {
    const places = moved(GRID, "a", { x: 6, y: 0 })
    expect(placeOf(places, "a")).toEqual([6, 0, 6, 2])
    expect(placeOf(places, "b")).toEqual([6, 2, 6, 4])
    for (let y = 0; y < 9; y += 1) {
      for (let x = 0; x < 12; x += 1) expect(coverless(moved(GRID, "b", { x, y }))).toBe(true)
    }
  })

  it("stops at the right edge when it grows", () => {
    expect(placeOf(resized(GRID, "b", { w: 20, h: 2 }), "b")).toEqual([6, 0, 6, 2])
  })

  it("adds one in the first hole that takes it", () => {
    const places = added([at("a", 0, 0, 6, 2), at("b", 0, 2, 12, 2)], "new", { w: 4, h: 2 })
    expect(placeOf(places, "new")).toEqual([6, 0, 4, 2])
    expect(placeOf(added(GRID, "new", { w: 12, h: 2 }), "new")).toEqual([0, 7, 12, 2])
  })

  it("changes the order one reads them in, in one column", () => {
    const places = swapped(GRID, "b", -1)
    expect(placeOf(places, "b").slice(0, 2)).toEqual([0, 0])
    expect(coverless(places)).toBe(true)
    expect(swapped(GRID, "a", -1)).toBe(GRID)
  })
})

describe("any grid", () => {
  // The same at each run: what fails once fails again.
  let seed = 7
  const upTo = (most: number) => {
    seed = (seed * 48271) % 2147483647
    return seed % most
  }
  const grids = Array.from({ length: 1500 }, () =>
    settled(
      Array.from({ length: 2 + upTo(6) }, (_, i) =>
        at(String(i), upTo(12), upTo(10), 1 + upTo(12), 1 + upTo(6)),
      ),
    ),
  )
  const order = (places: ReadonlyArray<GridPlace>) => inReadingOrder(places).map(({ id }) => id)

  it("keeps each of them, and covers none", () => {
    for (const grid of grids) {
      const id = String(upTo(grid.length))
      for (const next of [
        moved(grid, id, { x: upTo(12), y: upTo(20) }),
        resized(grid, id, { w: upTo(14), h: upTo(8) }),
        swapped(grid, id, 1),
        ...(["up", "down", "left", "right"] as const).map((arrow) => stepped(grid, id, arrow)),
      ]) {
        expect(next).toHaveLength(grid.length)
        expect(coverless(next)).toBe(true)
        expect(sameGrid(settled(next), next)).toBe(true)
      }
    }
  })

  it("does not change when one is put back where it was", () => {
    for (const grid of grids) {
      for (const { id, x, y } of grid) expect(moved(grid, id, { x, y })).toBe(grid)
    }
  })

  it("goes down past any neighbour, and moves by one in one column", () => {
    for (const grid of grids) {
      for (const place of grid) {
        const below = grid.some(
          ({ x, y, w }) => y > place.y && x < place.x + place.w && place.x < x + w,
        )
        if (below) expect(sameGrid(stepped(grid, place.id, "down"), grid)).toBe(false)
        const rank = order(grid).indexOf(place.id)
        if (rank < grid.length - 1) {
          expect(order(swapped(grid, place.id, 1)).indexOf(place.id)).toBeGreaterThan(rank)
        }
      }
    }
  })
})
