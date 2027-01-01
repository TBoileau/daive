/** What a plugin declares (`@daive/sdk/plugin`): shared by its server side and its web side. */
export { Account, ConnectionStatus } from "./connection.ts"
export {
  type AnyPlugin,
  configurable,
  definePlugin,
  type Plugin,
  type PluginEntry,
  RPC_PATH,
} from "./definePlugin.ts"
export { Failure } from "./Failure.ts"
export {
  accepts,
  Setting,
  SettingsSpec,
  SettingValue,
  type ValueOf,
  type ValuesOf,
} from "./settings.ts"
export { SourceStatus } from "./source.ts"
export { WaitingItem } from "./waiting.ts"
