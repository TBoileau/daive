import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure, SettingsSpec, SettingValue, WaitingItem } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import {
  ClaudeSettingsChange,
  ClaudeSettingsDocument,
  ClaudeSettingsView,
} from "./claudeSettings.ts"
import { CoreMessages } from "./messages.ts"
import { Quotas } from "./quotas.ts"

/** A plugin of `daive.config.ts`: it runs when it is on and has no problem. */
export const PluginStatus = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(["plugin", "connector"]),
  name: Text,
  description: Text,
  /** Whether I want it in this project, on this computer. */
  on: Schema.Boolean,
  /** Why it does not run though it is on. */
  problem: Schema.NullOr(Text),
})
export type PluginStatus = typeof PluginStatus.Type

export const ListPlugins = Rpc.make("ListPlugins", {
  success: Schema.Struct({
    /** The name of the project they are for. */
    project: Schema.String,
    plugins: Schema.Array(PluginStatus),
    /** Why `daive.config.ts` could not be read; `null` when it was, or when there is none. */
    configProblem: Schema.NullOr(Text),
  }),
})

/** Starts or stops a plugin at once; the page then loads again, for its pages come and go. */
export const TurnPlugin = Rpc.make("TurnPlugin", {
  payload: { plugin: Schema.String, on: Schema.Boolean },
  error: Failure,
})

/** What may be chosen for a plugin, what is, and what `daive.config.ts` fixes. */
export const PluginSettings = Schema.Struct({
  settings: SettingsSpec,
  values: Schema.Record(Schema.String, SettingValue),
  fixed: Schema.Array(Schema.String),
  /** The secrets that are set: what they are stays on the server side. */
  secrets: Schema.Array(Schema.String),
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

/** Keeps a secret out of the project, or forgets it with `null`. */
export const SaveSecret = Rpc.make("SaveSecret", {
  payload: {
    plugin: Schema.String,
    name: Schema.String,
    value: Schema.NullOr(Schema.RedactedFromValue(Schema.NonEmptyString)),
  },
  error: Failure,
})

/** Claude Code's own settings of this computer, without the secrets of their `env`. */
export const ReadClaudeSettings = Rpc.make("ReadClaudeSettings", { success: ClaudeSettingsView })

export const SaveClaudeSettings = Rpc.make("SaveClaudeSettings", {
  payload: {
    /** The document the change was made on, as it was read: `{}` when there was no file. */
    on: ClaudeSettingsDocument,
    change: ClaudeSettingsChange,
    /** The variables of `env` to set, or to remove with `null`, whose values stay on the server. */
    secrets: Schema.Record(Schema.String, Schema.NullOr(Schema.RedactedFromValue(Schema.String))),
  },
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
    TurnPlugin,
    ReadClaudeSettings,
    SaveClaudeSettings,
    ReadSettings,
    SaveSettings,
    SaveSecret,
    ListWaiting,
    ReadQuotas,
    WatchChanges,
  ),
})
