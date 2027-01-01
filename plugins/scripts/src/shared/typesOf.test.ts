import { assert, describe, it } from "vitest"
import { declarationsOf, typeOf } from "./typesOf.ts"

describe("the types of a script", () => {
  it("are those of a JSON Schema", () => {
    const schema = {
      type: "object",
      properties: {
        id: { type: "string", description: "Ends */ here" },
        to: { anyOf: [{ enum: ["todo", "done"] }, { type: "null" }] },
        tags: { type: "array", items: { $ref: "#/$defs/Tag" } },
      },
      required: ["id"],
      $defs: { Tag: { type: "object", properties: { n: { type: "integer" } }, required: ["n"] } },
    }
    assert.strictEqual(
      typeOf(schema),
      '{ /** Ends *\\/ here */ readonly "id": string; readonly "to"?: "todo" | "done" | null; readonly "tags"?: ReadonlyArray<{ readonly "n": number }> }',
    )
  })

  it("end when a schema holds itself", () => {
    const node = { type: "object", properties: { next: { $ref: "#/$defs/Node" } } }
    assert.include(typeOf({ $ref: "#/$defs/Node", $defs: { Node: node } }), "unknown")
  })

  it("let it do what it declares, and nothing else", () => {
    const nothing = { inputs: [], outputs: [], actions: [] }
    assert.include(declarationsOf(nothing, {}, []), "act: (action: never")
    const input = { type: "object", properties: { id: { type: "string" } }, required: ["id"] }
    const known = [{ id: "issues.read", help: "Reads one.", input }]
    const written = declarationsOf({ ...nothing, actions: ["issues.read", "gone.do"] }, {}, known)
    assert.include(written, '(action: "issues.read", input: { readonly "id": string })')
    assert.include(written, '(action: "gone.do", input?: unknown)')
  })
})
