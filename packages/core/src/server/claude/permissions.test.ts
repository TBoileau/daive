import { mkdtempSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { PermissionUpdate } from "@anthropic-ai/claude-agent-sdk"
import { assert, describe, it } from "@effect/vitest"
import { isOutside, permissionsOf, rulesOf } from "./permissions.ts"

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

describe("the rules Claude Code is given", () => {
  it("never open the files of the whole computer", () => {
    assert.deepStrictEqual(
      permissionsOf({
        allow: ["Read", "Write", "Bash", "Edit(docs/**)"],
        ask: ["Read"],
        deny: ["WebFetch"],
      }),
      { allow: ["Bash", "Edit(docs/**)"], ask: ["Read"], deny: ["WebFetch"] },
    )
  })
})

describe("what is read out of the project", () => {
  it("is told from its path", () => {
    for (const [path, outside] of [
      ["/work/shop/src/a.ts", false],
      ["src/..a.ts", false],
      ["../secrets", true],
      ["/work/shopping", true],
      ["~/.ssh/id_rsa", true],
      ["~", true],
      ["~notes", false],
    ] as const) {
      assert.strictEqual(isOutside("/work/shop", "Read", { file_path: path }), outside, path)
    }
    for (const [pattern, outside] of [
      ["**", false],
      ["src/**/*.ts", false],
      ["/home/ada/.ssh/*", true],
      ["../*", true],
      ["~/.ssh/*", true],
    ] as const) {
      assert.strictEqual(isOutside("/work/shop", "Glob", { pattern }), outside, pattern)
    }
    assert.isFalse(isOutside("/work/shop", "Grep", { pattern: "../" }))
  })

  it("is told through a link of the project too", () => {
    const folder = mkdtempSync(join(tmpdir(), "daive-"))
    symlinkSync("/etc", join(folder, "linked"))
    assert.isTrue(isOutside(folder, "Read", { file_path: "linked/hosts" }))
    assert.isFalse(isOutside(folder, "Read", { file_path: "new/file" }))
  })
})
