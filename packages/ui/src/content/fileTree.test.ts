import { describe, expect, it } from "vitest"
import { filesIn, fileTree, foldersIn } from "./fileTree.ts"

const tree = fileTree(
  ["src/cart/storage.ts", "README.md", "src/cart/hooks/use.ts", "docs/a/b/c.md"].map((path) => ({
    path,
  })),
)

describe("a tree of files", () => {
  it("puts folders first, and folders that hold only one in one line", () => {
    expect(tree.map(({ name }) => name)).toEqual(["docs/a/b", "src/cart", "README.md"])
    expect(foldersIn(tree)).toEqual(["docs/a/b", "src/cart", "src/cart/hooks"])
  })
  it("lists its files in the order it shows them", () => {
    expect(filesIn(tree).map(({ path }) => path)).toEqual([
      "docs/a/b/c.md",
      "src/cart/hooks/use.ts",
      "src/cart/storage.ts",
      "README.md",
    ])
  })
})
