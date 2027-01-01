import { assert, describe, it } from "@effect/vitest"
import { SECTIONS, SETTINGS } from "./claudeCatalog.ts"
import { HOOK_EVENTS } from "./claudeHooks.ts"
import { ClaudeMessages } from "./messages.ts"

describe("the texts of Settings, Claude Code", () => {
  it("names each setting, its help, its group, each hook event and each section", () => {
    const messages: Readonly<Record<string, unknown>> = ClaudeMessages.messages.en
    for (const setting of SETTINGS) {
      assert.isString(messages[`s_${setting.id}`], `s_${setting.id}`)
      assert.isString(messages[`s_${setting.id}Help`], `s_${setting.id}Help`)
      assert.isString(messages[`g_${setting.group}`], `g_${setting.group}`)
    }
    for (const event of HOOK_EVENTS) {
      assert.isString(messages[`e_${event}`], `e_${event}`)
    }
    for (const section of SECTIONS) {
      assert.isString(messages[`sec_${section}`], `sec_${section}`)
      assert.isString(messages[`sec_${section}Intro`], `sec_${section}Intro`)
    }
  })
})
