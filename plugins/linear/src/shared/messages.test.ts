import { copyIssues } from "@daive/sdk/i18n"
import { assert, it } from "vitest"
import { LinearMessages } from "./messages.ts"

it("keeps to the writing rules", () => {
  assert.deepStrictEqual(copyIssues(LinearMessages), [])
})
