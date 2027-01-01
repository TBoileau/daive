import { Text } from "@daive/sdk/i18n"
import { definePlugin } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { CoreMessages } from "./messages.ts"

/** A plugin of `daive.config.ts`, and whether it runs. */
export const PluginStatus = Schema.Struct({
  id: Schema.String,
  name: Text,
  description: Text,
  /** Why it does not run; `null` when it does. */
  problem: Schema.NullOr(Text),
})
export type PluginStatus = typeof PluginStatus.Type

export const ListPlugins = Rpc.make("ListPlugins", {
  success: Schema.Struct({
    plugins: Schema.Array(PluginStatus),
    /** Why `daive.config.ts` could not be read; `null` when it was, or when there is none. */
    configProblem: Schema.NullOr(Text),
  }),
})

/** The id of each plugin that changed, as it does. */
export const WatchChanges = Rpc.make("WatchChanges", { success: Schema.String, stream: true })

/** The core itself, declared as anyone else would. */
export const core = definePlugin("core", {
  name: CoreMessages.text("core"),
  description: CoreMessages.text("coreDescription"),
  rpcs: RpcGroup.make(ListPlugins, WatchChanges),
})
