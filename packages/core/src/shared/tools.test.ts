import { BUILTIN_TOOL_NAMES } from "@anthropic-ai/claude-agent-sdk"
import { assert, describe, it } from "vitest"
import { placeRules, type ToolRules, toolPermission, withDefaults } from "./toolRules.ts"
import { TOOL_NAMES } from "./tools.ts"

describe("the tools of Claude Code", () => {
  it("are all there", () => {
    assert.deepStrictEqual([...TOOL_NAMES].sort(), [...BUILTIN_TOOL_NAMES].sort())
  })
})

describe("the rules of the tools", () => {
  const rules: ToolRules = { allow: ["Bash"], ask: ["Bash", "Read"], deny: ["Write"] }

  it("say never before ask, and ask before allow", () => {
    assert.strictEqual(toolPermission(rules, "Bash"), "ask")
    assert.strictEqual(toolPermission(rules, "Read"), "ask")
    assert.strictEqual(toolPermission(rules, "Write"), "deny")
    assert.strictEqual(toolPermission(rules, "Grep"), "allow")
    assert.strictEqual(toolPermission(rules, "WebFetch"), "ask")
  })

  it("say what Claude Code would not ask by itself", () => {
    const said: ToolRules = { allow: ["SendMessage"], ask: [], deny: [] }
    const tools = ["Bash", "Read", "TodoWrite", "CronCreate", "SendMessage"]
    assert.deepStrictEqual(withDefaults(said, tools), {
      allow: ["SendMessage", "TodoWrite"],
      ask: ["CronCreate"],
      deny: [],
    })
  })

  it("are in one list at a time once placed", () => {
    assert.deepStrictEqual(placeRules(rules, ["Bash", "Bash(ls:*)"], "deny"), {
      allow: [],
      ask: ["Read"],
      deny: ["Write", "Bash", "Bash(ls:*)"],
    })
    assert.deepStrictEqual(placeRules(rules, ["Bash", "Read"], null), {
      allow: [],
      ask: [],
      deny: ["Write"],
    })
  })
})
