// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import * as kit from "./index.ts"

const root = join(import.meta.dirname, "..")
const filesOf = (folder: string, ending: RegExp) =>
  readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((name) => ending.test(name))
    .map((name) => ({ name, text: readFileSync(join(root, folder, name), "utf8") }))

/** What React draws: a function, or the object `memo`, `forwardRef` and `lazy` give. */
const isComponent = (name: string, value: unknown) =>
  /^[A-Z][a-z]/.test(name) &&
  (typeof value === "function" ||
    (typeof value === "object" && value !== null && "$$typeof" in value))

/** They give something to others and draw nothing, or are another name of one that has its story. */
const WITHOUT_STORY = new Set([
  "TooltipProvider",
  "PageContextPort",
  "DocumentTitleContext",
  "PageMarkContext",
  "KeyValue",
])

describe("the kit", () => {
  it("depends on nothing of Daive, nor on Effect", () => {
    const wrong = filesOf("src", /\.tsx?$/).filter(({ text }) =>
      /from "(?:@daive\/|effect["/]|@effect\/|(?:\.\.\/){2,}(?:sdk|core)\/)/.test(text),
    )
    expect(wrong.map(({ name }) => name)).toEqual([])
  })

  it("shows every component in a story", () => {
    const stories = filesOf("stories", /\.stories\.tsx$/)
      .map(({ text }) => text)
      .join("\n")
    const missing = Object.entries(kit)
      .filter(([name, value]) => isComponent(name, value) && !WITHOUT_STORY.has(name))
      .map(([name]) => name)
      .filter((name) => !new RegExp(`<${name}\\b|component: ${name}\\b`).test(stories))
    expect(missing).toEqual([])
  })
})
