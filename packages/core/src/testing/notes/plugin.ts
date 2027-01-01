import { literal } from "@daive/sdk/i18n"
import { definePlugin } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"

/** A plugin as small as one can be that has everything: the tests of the core run it. */
export const notes = definePlugin("notes", {
  name: literal("Notes"),
  description: literal("What the tests write down."),
  options: Schema.Struct({ greeting: Schema.String }),
  settings: {
    loud: { kind: "toggle", label: literal("Loud"), initial: false },
    most: { kind: "number", label: literal("At most"), initial: 10, min: 1, max: 50 },
    tags: { kind: "list", label: literal("Tags"), pattern: "^[a-z]+$", initial: [] },
    key: { kind: "secret", label: literal("Key") },
  },
  events: { added: literal("A note is written") },
  rpcs: RpcGroup.make(
    Rpc.make("ListNotes", { success: Schema.Array(Schema.String) }),
    Rpc.make("AddNote", { payload: { note: Schema.String } }),
  ),
})
