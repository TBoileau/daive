import { copyIssues } from "@daive/sdk/i18n"
import { assert, it } from "vitest"
import { GitHubMessages } from "./messages.ts"

it("keeps to the writing rules", () => {
  assert.deepStrictEqual(copyIssues(GitHubMessages), [])
})
