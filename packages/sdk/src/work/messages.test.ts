import { assert, it } from "vitest"
import { copyIssues } from "../i18n/index.ts"
import { SdkMessages } from "../web/messages.ts"
import { WorkTemplatesMessages } from "./messages.ts"

it("keeps to the writing rules", () => {
  for (const words of [WorkTemplatesMessages, SdkMessages]) {
    assert.deepStrictEqual(copyIssues(words), [])
  }
})
