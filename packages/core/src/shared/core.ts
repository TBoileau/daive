import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure, SettingsSpec, SettingValue, WaitingItem } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { CoreMessages } from "./messages.ts"
import { Quotas } from "./quotas.ts"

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

/** What may be chosen for a plugin, what is, and what `daive.config.ts` fixes. */
export const PluginSettings = Schema.Struct({
  settings: SettingsSpec,
  values: Schema.Record(Schema.String, SettingValue),
  fixed: Schema.Array(Schema.String),
})
export type PluginSettings = typeof PluginSettings.Type

export const ReadSettings = Rpc.make("ReadSettings", {
  payload: { plugin: Schema.String },
  success: PluginSettings,
  error: Failure,
})

export const SaveSettings = Rpc.make("SaveSettings", {
  payload: { plugin: Schema.String, values: Schema.Record(Schema.String, SettingValue) },
  error: Failure,
})

/** What waits for me, by plugin. */
export const ListWaiting = Rpc.make("ListWaiting", {
  success: Schema.Array(Schema.Struct({ plugin: Schema.String, items: Schema.Array(WaitingItem) })),
})

/** How much of my Claude plan is used, read at most once a minute. */
export const ReadQuotas = Rpc.make("ReadQuotas", { success: Quotas, error: Failure })

/** The id of each plugin that changed, as it does. */
export const WatchChanges = Rpc.make("WatchChanges", { success: Schema.String, stream: true })

/** The core itself, declared as anyone else would. */
export const core = definePlugin("core", {
  name: CoreMessages.text("core"),
  description: CoreMessages.text("coreDescription"),
  settings: {
    theme: {
      kind: "choice",
      label: CoreMessages.text("theme"),
      help: CoreMessages.text("themeHint"),
      initial: "system",
      options: [
        { value: "system", label: CoreMessages.text("themeSystem") },
        { value: "light", label: CoreMessages.text("themeLight") },
        { value: "dark", label: CoreMessages.text("themeDark") },
      ],
    },
    home: {
      kind: "text",
      label: CoreMessages.text("homeView"),
      help: CoreMessages.text("homeViewHint"),
      initial: "/",
    },
  },
  rpcs: RpcGroup.make(
    ListPlugins,
    ReadSettings,
    SaveSettings,
    ListWaiting,
    ReadQuotas,
    WatchChanges,
  ),
})
