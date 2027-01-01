import { literal } from "@daive/sdk/i18n"
import { definePlugin } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"

/** A plugin as small as one can be that has everything: the tests of the core run it. */
export const notes = definePlugin("notes", {
  name: literal("Notes"),
  description: literal("What the tests write down."),
  options: Schema.Struct({ greeting: Schema.String }),
  rpcs: RpcGroup.make(
    Rpc.make("ListNotes", { success: Schema.Array(Schema.String) }),
    Rpc.make("AddNote", { payload: { note: Schema.String } }),
  ),
})
