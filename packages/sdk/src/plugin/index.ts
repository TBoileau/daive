/** What a plugin declares (`@daive/sdk/plugin`): shared by its server side and its web side. */
export { type About, type Access, personal, RequestAbout, reads, writes } from "./access.ts"
export {
  Account,
  CALLBACK,
  ConnectionStatus,
  callbackOf,
  connectionRpcs,
} from "./connection.ts"
export {
  type AnyPlugin,
  configurable,
  defineConnector,
  definePlugin,
  type Plugin,
  type PluginEntry,
  type PluginKind,
  RPC_PATH,
} from "./definePlugin.ts"
export type { EventKind, EventKinds } from "./events.ts"
export { Failure } from "./Failure.ts"
export {
  accepts,
  type FixableOf,
  initialOf,
  Setting,
  SettingsSpec,
  SettingValue,
  type ValueOf,
  type ValuesOf,
} from "./settings.ts"
export { SourceStatus } from "./source.ts"
export { FileProblems, WasVersion } from "./version.ts"
export { WaitingItem } from "./waiting.ts"
