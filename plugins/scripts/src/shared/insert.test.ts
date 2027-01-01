import { assert, describe, it } from "vitest"
import { callOf, newLineIn, takingEdit } from "./insert.ts"

it("writes the call of an action with what it must be given", () => {
  assert.strictEqual(
    callOf({
      id: "issues.comment",
      input: {
        type: "object",
        properties: {
          issue: { type: "string" },
          "the-body": { type: "string" },
          kind: { enum: ["a}", "b"] },
          most: { type: "number" },
          more: { type: "string" },
        },
        required: ["issue", "the-body", "kind", "most"],
      },
    }),
    // biome-ignore lint/suspicious/noTemplateCurlyInString: a snippet
    'await act("issues.comment", { issue: "${1:}", "the-body": "${2:}", kind: ${3:"a\\}"}, most: ${4:0} })',
  )
  assert.strictEqual(callOf({ id: "issues.list", input: {} }), 'await act("issues.list")')
})

describe("what a script takes", () => {
  const after = (source: string, name: string) => {
    const edit = takingEdit(source, name)
    return edit === null
      ? null
      : source.slice(0, edit.offset) + edit.text + source.slice(edit.offset + edit.length)
  }

  it("is added to what it takes already", () => {
    assert.strictEqual(
      after("export default defineScript(async ({ log }) => {})", "act"),
      "export default defineScript(async ({ act, log }) => {})",
    )
    assert.strictEqual(
      after("defineScript(({\n  log,\n}) => 1)", "act"),
      "defineScript(({ act,\n  log,\n}) => 1)",
    )
    assert.strictEqual(
      after("defineScript(async () => {})", "act"),
      "defineScript(async ({ act }) => {})",
    )
    assert.strictEqual(
      after("defineScript(async ({}) => {})", "act"),
      "defineScript(async ({ act }) => {})",
    )
  })

  it("keeps what is written there", () => {
    assert.strictEqual(
      after("defineScript(async ({\n  log, // act\n  ...others\n}) => {})", "act"),
      "defineScript(async ({ act,\n  log, // act\n  ...others\n}) => {})",
    )
  })

  it("is left alone when it is taken, or taken otherwise", () => {
    for (const source of [
      "defineScript(async ({ act, log }) => {})",
      "defineScript(async ({ act: does }) => {})",
      "defineScript(async (context) => {})",
      "defineScript(async ({ item: { id } }) => {})",
      "export default run",
    ]) {
      assert.isNull(after(source, "act"))
    }
  })
})

it("finds where a line is added to what a script does", () => {
  const at = (source: string) => {
    const found = newLineIn(source)
    return found === null ? null : [source.slice(found.offset).split("\n")[0], found.line]
  }
  assert.deepEqual(at("defineScript(async () => {\n  a()\n})\n"), ["})", 3])
  assert.deepEqual(at("defineScript(async () => {\n  a()\n  return {\n    b,\n  }\n})"), [
    "  return {",
    3,
  ])
  assert.deepEqual(at("defineScript(async () => {\n  return 1\n  a()\n})"), ["})", 4])
  assert.deepEqual(at("defineScript(() => {\n  a()\n})\nmake({\n  b,\n})"), ["})", 3])
  assert.isNull(at("defineScript(run)"))
  assert.isNull(at("make({\n  b,\n})\ndefineScript(run)"))
})
