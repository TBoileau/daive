import { Failure } from "@daive/sdk/plugin"
import { assert, describe, it } from "vitest"
import { importsIn, importsUnseen, parseAutomation } from "./automationFile.ts"

describe("the file of an agent", () => {
  const read = (content: string) =>
    parseAutomation("agent", "triage", "daive/agents/triage.md", content)

  it("says what it is for, what starts it, what it may do, then its instructions", () => {
    const agent = read(
      '---\ndescription: "Sorts new issues"\non: issues.created\nactions: [issues.read, issues.comment]\n---\n\nRead the issue.\n',
    )
    assert.deepInclude(agent, {
      id: "agent:triage",
      description: "Sorts new issues",
      on: "issues.created",
      actions: ["issues.read", "issues.comment"],
      tools: [],
      model: null,
      source: "Read the issue.",
    })
  })

  it("may be instructions alone", () => {
    assert.deepInclude(read("Say hello."), { on: null, actions: [], source: "Say hello." })
  })

  it("is refused with a word nobody knows, or nothing to do", () => {
    assert.instanceOf(read("---\naction: issues.read\n---\nHello"), Failure)
    assert.instanceOf(read("---\non: issues.created\n---\n"), Failure)
  })
})

describe("the file of a script", () => {
  it("says it in the comment at its top", () => {
    const script = parseAutomation(
      "script",
      "hello",
      "daive/scripts/hello.ts",
      "/**\n * Greets new\n * issues.\n *\n * @on issues.created\n * @actions issues.comment\n */\nexport default 1\n",
    )
    assert.deepInclude(script, {
      description: "Greets new issues.",
      on: "issues.created",
      actions: ["issues.comment"],
    })
  })

  it("is known to import what its text does not name", () => {
    for (const code of ["import(name)", "import(`./a.ts`)", 'require("./a.ts")']) {
      assert.isTrue(importsUnseen(code), code)
    }
    assert.isFalse(importsUnseen('import a from "./a.ts"\nawait import("./b.ts")'))
  })

  it("names all it imports", () => {
    assert.deepStrictEqual(
      importsIn(
        'import a from "./a.ts"\nimport "../b.ts"\nimport x from "effect"\nawait import("./c.ts")\nexport * from "./d.ts"',
      ),
      ["./a.ts", "../b.ts", "effect", "./c.ts", "./d.ts"],
    )
  })
})
