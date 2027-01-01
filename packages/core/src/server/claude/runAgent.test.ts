import type { PermissionUpdate } from "@anthropic-ai/claude-agent-sdk"
import { assert, describe, it } from "@effect/vitest"
import { isOutside, rulesOf } from "./runAgent.ts"

const rule = (toolName: string, ruleContent: string): PermissionUpdate => ({
  type: "addRules",
  behavior: "allow",
  destination: "localSettings",
  rules: [{ toolName, ruleContent }],
})
const edits: PermissionUpdate = { type: "setMode", mode: "acceptEdits", destination: "session" }
const folder: PermissionUpdate = {
  type: "addDirectories",
  directories: ["/etc"],
  destination: "session",
}

describe("what “always” stands for", () => {
  it("is all that Claude Code suggests", () => {
    assert.deepStrictEqual(
      rulesOf("Bash", { suggestions: [rule("Bash", "git add:*"), rule("Bash", "git push:*")] }),
      ["Bash(git add:*)", "Bash(git push:*)"],
    )
  })

  it("is the tool for an edit of the project, and nothing out of it", () => {
    assert.deepStrictEqual(rulesOf("Write", { suggestions: [edits] }), ["Write"])
    assert.isEmpty(rulesOf("Bash", { suggestions: [edits] }))
    assert.deepStrictEqual(rulesOf("Bash", { suggestions: [edits, rule("Bash", "touch a *")] }), [
      "Bash(touch a *)",
    ])
    assert.isEmpty(rulesOf("Write", { suggestions: [edits, folder] }))
    assert.isEmpty(rulesOf("Bash", { suggestions: [rule("Bash", "ls:*"), folder] }))
  })

  it("is nothing when nothing is suggested, or when nobody judged the call", () => {
    assert.isEmpty(rulesOf("Monitor", {}))
    const suggestions = [rule("Bash", "ls:*")]
    assert.isEmpty(rulesOf("Bash", { suggestions, suppressAlwaysAllowRule: true }))
    assert.isEmpty(rulesOf("Bash", { suggestions, autoModeUnchecked: true }))
  })
})

describe("what is read out of the project", () => {
  it("is told from its path", () => {
    for (const [path, outside] of [
      ["/work/shop/src/a.ts", false],
      ["src/..a.ts", false],
      ["../secrets", true],
      ["/work/shopping", true],
    ] as const) {
      assert.strictEqual(isOutside("/work/shop", { file_path: path }), outside, path)
    }
    assert.isFalse(isOutside("/work/shop", { pattern: "**" }))
  })
})
