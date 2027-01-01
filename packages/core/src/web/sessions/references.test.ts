import { expect, it } from "vitest"
import { citedIn, pathOffered } from "./references.ts"

it("offers a folder that has the name of a kind by another path", () => {
  const prefixes = ["agent", "issue"]
  expect(pathOffered("agent/", prefixes)).toBe("./agent/")
  expect(pathOffered("agents/", prefixes)).toBe("agents/")
  expect(pathOffered("src/agent/", prefixes)).toBe("src/agent/")
})

it("asks once for all a conversation points at, but for what is being written", () => {
  const at = { at: null }
  expect(
    citedIn([
      { kind: "me", id: "1", ...at, text: "Start @agent/triage on @issue/DAI-1", images: 0 },
      { kind: "claude", id: "2", ...at, text: "@agent/triage is on @issue/DAI-1", writing: false },
      {
        ...{ kind: "told", id: "3", ...at, text: "See @issue/DAI-2", ended: "done" },
        from: { type: "run", id: "abcd1234", name: "Triage" },
      },
      { kind: "claude", id: "4", ...at, text: "And @issue/DAI-3", writing: true },
    ]),
  ).toBe("@agent/triage @issue/DAI-1 @issue/DAI-2 @run/abcd1234")
})
