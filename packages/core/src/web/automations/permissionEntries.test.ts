import { literal, type Text } from "@daive/sdk/i18n"
import { assert, describe, it } from "vitest"
import { TOOL_NAMES } from "../../shared/tools.ts"
import { commonOf, filtered, groupsOf, placesOf, preciseOf } from "./permissionEntries.ts"

const action = (id: string, permission: "allow" | "ask", effect: "read" | "write") => ({
  ...{ id, permission, effect },
  title: literal(id === "issues.read" ? "Read an issue" : "Comment"),
  help: "",
})
const rules = { allow: ["Bash(ls:*)", "WebSearch"], ask: [], deny: ["Bash"] }
const groups = groupsOf(
  [action("issues.read", "allow", "read"), action("issues.comment", "ask", "write")],
  rules,
)
const words = (text: Text) => ("literal" in text ? text.literal : "")

describe("the permissions", () => {
  it("hold what the plugins offer, then every tool", () => {
    const [first, ...tools] = groups
    assert.deepInclude(first, { kind: "actions", key: "issues" })
    assert.lengthOf(
      tools.flatMap(({ entries }) => entries),
      TOOL_NAMES.length,
    )
  })

  it("are found by word and by what is allowed", () => {
    const ids = (search: string, permission: "all" | "allow" | "deny") =>
      filtered(groups, search, permission, words).flatMap(({ entries }) =>
        entries.map(({ id }) => id),
      )
    assert.deepStrictEqual(ids("an issue", "all"), ["issues.read"])
    assert.deepStrictEqual(ids("", "deny"), ["Bash"])
    assert.deepStrictEqual(ids("web", "allow"), ["WebSearch"])
  })

  it("say what a group has in common", () => {
    assert.isNull(commonOf(groups[0]?.entries ?? []))
    assert.strictEqual(commonOf(groups[0]?.entries.slice(0, 1) ?? []), "allow")
  })

  it("write nothing for what a tool has anyway", () => {
    assert.deepStrictEqual(placesOf(["Read", "Bash"], "ask"), [
      { rules: ["Bash"], list: null },
      { rules: ["Read"], list: "ask" },
    ])
    assert.deepStrictEqual(placesOf(["Bash"], "deny"), [{ rules: ["Bash"], list: "deny" }])
  })

  it("keep the precise rules apart", () => {
    assert.deepStrictEqual(preciseOf(rules), { allow: ["Bash(ls:*)"], ask: [], deny: [] })
  })
})
