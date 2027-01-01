import { describe, expect, it } from "vitest"
import { isOwnImage, trendOf } from "./generic.ts"

const figure = (history: ReadonlyArray<number>, better?: "up" | "down") =>
  trendOf({ type: "number", value: history.at(-1) ?? 0, history, better })

describe("a figure", () => {
  it("says which way it goes, and whether that is good news", () => {
    expect(figure([4, 9, 12], "up")).toEqual({ by: 8, way: "up", tone: "success" })
    expect(figure([4, 12], "down")).toEqual({ by: 8, way: "up", tone: "danger" })
    expect(figure([4, 12])).toEqual({ by: 8, way: "up", tone: "neutral" })
    expect(figure([4, 4], "up")?.tone).toBe("neutral")
  })

  it("compares nothing with itself", () => {
    expect(figure([4])).toBeNull()
    expect(figure([])).toBeNull()
  })
})

it("draws no image of another site", () => {
  expect(isOwnImage("/files/shot.png")).toBe(true)
  expect(isOwnImage("data:image/png;base64,AAAA")).toBe(true)
  for (const src of [
    "//a.com/x.png",
    "/\\a.com/x",
    "/\t/a.com/x",
    "/\n\\a.com",
    "https://a.com/x.png",
    "data:image/svg+xml,x",
  ]) {
    expect(isOwnImage(src), src).toBe(false)
  }
})
