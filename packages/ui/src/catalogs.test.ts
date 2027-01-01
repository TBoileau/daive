import { describe, expect, it } from "vitest"
import { componentsCatalogs } from "./catalogs.ts"
import { copyIssues } from "./i18n/index.ts"

describe("components catalogs", () => {
  it("follow the copy rules", () => {
    expect(componentsCatalogs.flatMap(copyIssues)).toEqual([])
  })
})
