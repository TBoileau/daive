import { assert, it } from "vitest"
import { copyIssues } from "../../i18n/index.ts"
import { RunnableMessages } from "./messages.ts"

it("keeps to the writing rules", () => {
  assert.deepStrictEqual(copyIssues(RunnableMessages), [])
})
