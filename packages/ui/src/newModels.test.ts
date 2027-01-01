// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { activityLevel } from "./charts/ActivityHeatmap.tsx"
import { sparkPoints } from "./charts/Sparkline.tsx"
import { treeLines } from "./data/TreeView.tsx"
import { acceptsFile } from "./forms/FileDrop.tsx"
import { pagesShown } from "./navigation/Pagination.tsx"
import { parseTyped, stepped } from "./primitives/NumberField.tsx"

describe("stepped", () => {
  it("has no floating point noise", () => {
    expect(stepped(0.1, 0.2)).toBe(0.3)
    expect(stepped(1, 0.00001)).toBe(1.00001)
    expect(stepped(1, 1e-7)).toBe(1.0000001)
  })
  it("stays inside the bounds, and starts from the nearest to zero", () => {
    expect(stepped(9, 5, 0, 10)).toBe(10)
    expect(stepped(null, 1, 5, 10)).toBe(5)
    expect(stepped(null, 1, -10, -5)).toBe(-5)
    expect(stepped(null, 1)).toBe(0)
  })
})

describe("pagesShown", () => {
  it("offers as many places wherever one is", () => {
    for (let page = 1; page <= 20; page++) expect(pagesShown(page, 20)).toHaveLength(7)
  })
  it("always offers the current, the first and the last", () => {
    for (let page = 1; page <= 20; page++) {
      expect(pagesShown(page, 20)).toEqual(expect.arrayContaining([1, page, 20]))
    }
  })
  it("holds with few pages, or none", () => {
    expect(pagesShown(1, 1)).toEqual([1])
    expect(pagesShown(1, 0)).toEqual([])
  })
})

describe("treeLines", () => {
  const nodes = [{ id: "a", label: "a", children: [{ id: "b", label: "b" }] }]
  it("shows the children of open branches only", () => {
    expect(treeLines(nodes, new Set()).map(({ node }) => node.id)).toEqual(["a"])
    const lines = treeLines(nodes, new Set(["a"]))
    expect(lines.map(({ node, level, parent }) => [node.id, level, parent])).toEqual([
      ["a", 1, null],
      ["b", 2, "a"],
    ])
  })
})

describe("acceptsFile", () => {
  const png = { name: "Shot.PNG", type: "image/png" }
  it("reads endings, families and types", () => {
    expect(acceptsFile(png, ".png")).toBe(true)
    expect(acceptsFile(png, "image/*")).toBe(true)
    expect(acceptsFile(png, "image/png, .pdf")).toBe(true)
    expect(acceptsFile(png, ".pdf")).toBe(false)
  })
  it("takes everything when nothing is said", () => {
    expect(acceptsFile(png, undefined)).toBe(true)
    expect(acceptsFile(png, " , ")).toBe(true)
  })
})

describe("small charts", () => {
  it("draws a flat line in the middle, and nothing from nothing", () => {
    const [first, last] = sparkPoints([4, 4])
    expect(first?.[1]).toBe(last?.[1])
    expect(sparkPoints([])).toEqual([])
    expect(sparkPoints([7]).flat().every(Number.isFinite)).toBe(true)
  })
  it("shows a day that had one thing, however small", () => {
    expect(activityLevel(1, 1000)).toBe(1)
    expect(activityLevel(1000, 1000)).toBe(4)
    expect(activityLevel(0, 1000)).toBe(0)
    expect(activityLevel(0, 0)).toBe(0)
  })
})

describe("parseTyped", () => {
  it("reads the comma as the language does", () => {
    expect(parseTyped("1,234", "en-US")).toBe(1234)
    expect(parseTyped("1,5", "en-US")).toBe(1.5)
    expect(parseTyped("1,234", "fr-FR")).toBe(1.234)
    expect(parseTyped("1.234,5", "de-DE")).toBe(1234.5)
    expect(parseTyped("1 234.5", "en-US")).toBe(1234.5)
  })
  it("refuses what is not a number yet", () => {
    for (const text of ["", "-", "a", "1,2,3"]) expect(parseTyped(text, "en-US")).toBeNull()
  })
})
