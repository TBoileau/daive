import { assert, describe, it } from "vitest"
import { descriptionOf, instructionsOf, withDescription, withInstructions } from "./frontMatter.ts"

const skill = (entry: string) => `---
# Kept by the team
name: review
${entry}
allowed-tools: [Read, "Bash(git *)"] # no more
x-unknown:
  - one
---

# Review

Look at it.
`

describe("the description of a skill", () => {
  const ways: ReadonlyArray<readonly [written: string, read: string, rest: string]> = [
    ["description: Reviews a change", "Reviews a change", ""],
    ["description: Reviews # for now", "Reviews", " # for now"],
    ['description: "Reviews: a \\"change\\" # 1" # note', 'Reviews: a "change" # 1', " # note"],
    ["description: 'It''s\n  a review'", "It's a review", ""],
    ["description: Reviews\n  a change", "Reviews a change", ""],
    ["description: >- # folded\n  Reviews\n  a # change\n", "Reviews a # change", " # folded"],
    ["description: |\n  One\n\n  Two", "One\n\nTwo", ""],
    ["description:\n  Further in", "Further in", ""],
    ["description:", "", ""],
    // Not YAML, and yet how many are written.
    ["description: Use when: it breaks", "Use when: it breaks", ""],
    ["description: Use when: PR #12", "Use when: PR #12", ""],
    ["description: Fixes\nargument-hint: [issue] [pr]", "Fixes", "\nargument-hint: [issue] [pr]"],
  ]

  it.each(ways)("is read and replaced alone: %s", (written, read, rest) => {
    const text = skill(written)
    assert.strictEqual(descriptionOf(text), read)
    const next = withDescription(text, "Another: one")
    const blank = written.endsWith("\n") ? "\n" : ""
    assert.strictEqual(next, skill(`description: "Another: one"${rest}${blank}`))
  })

  it("keeps the comment that follows it, further in", () => {
    assert.strictEqual(
      withDescription(skill("description: One\n  # why\n"), "Two"),
      skill("description: Two\n  # why\n"),
    )
  })

  it("may take several lines, and any sign", () => {
    for (const words of [
      "One\n\n- two: x\n  three # four",
      "---",
      "# no",
      "true",
      "a\\b \"c\" 'd'",
    ]) {
      const next = withDescription(skill("description: One"), words)
      assert.strictEqual(descriptionOf(next ?? ""), words)
      assert.strictEqual(instructionsOf(next ?? ""), "# Review\n\nLook at it.\n")
    }
  })

  it("is added where there is none", () => {
    assert.strictEqual(
      withDescription("Do it.\n", "Does it"),
      "---\ndescription: Does it\n---\n\nDo it.\n",
    )
    assert.strictEqual(
      withDescription("---\nname: a\n---\nDo it.", "Does it"),
      "---\nname: a\ndescription: Does it\n---\nDo it.",
    )
  })

  it("is left alone when its front matter cannot be read", () => {
    for (const text of [
      "---\nname: a\nDo it.\n",
      "---\n{ a: [\n---\n",
      "---\ndescription: [a]\n---\n",
    ]) {
      assert.isNull(descriptionOf(text))
      assert.isNull(withDescription(text, "Does it"))
    }
    // Read, but not on a line of its own.
    assert.isNull(withDescription(skill("description:\n  # why\n  Further in"), "Does it"))
    assert.isNull(withDescription("---\n{ description: a }\n---\n", "Does it"))
  })
})

it("is read in time, whatever is in it", () => {
  const gap = " ".repeat(120_000)
  const from = Date.now()
  for (const entry of [
    `description: a${gap}b: c`,
    `description: a${gap}\n  b`,
    `name: a${gap}: b`,
  ]) {
    const text = `---\n${entry}\n---\n`
    descriptionOf(text)
    withDescription(text, "New")
  }
  assert.isBelow(Date.now() - from, 2000)
})

it("never makes instructions into a front matter", () => {
  const next = withInstructions("Look.", "---\nallowed-tools: Bash\n---\nLook.")
  assert.strictEqual(instructionsOf(next), "---\nallowed-tools: Bash\n---\nLook.")
})

it("writes instructions with the ends of line of the file", () => {
  const text = "---\r\nname: a\r\n---\r\n\r\nOne\r\nTwo"
  assert.strictEqual(instructionsOf(text), "One\nTwo")
  assert.strictEqual(withInstructions(text, "One\nTwo"), text)
  assert.strictEqual(
    withInstructions(text, "One\nThree\n"),
    "---\r\nname: a\r\n---\r\n\r\nOne\r\nThree\r\n",
  )
  assert.strictEqual(
    withDescription(text, "Does it")?.includes("a\r\ndescription: Does it\r\n---"),
    true,
  )
})
