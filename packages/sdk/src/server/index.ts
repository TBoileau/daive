/** The server side of a plugin (`@daive/sdk/server`). It runs in Node, never in the page. */

export { type Action, Actions, Events, type Happened } from "./automation.ts"
export { type Contract, Contracts, defineContract } from "./Contracts.ts"
export {
  defineServerPlugin,
  type PluginApp,
  type PluginServices,
  type ServerPlugin,
} from "./defineServerPlugin.ts"
export { type Connection, Grant, makeConnection, type Renewed } from "./makeConnection.ts"
export {
  type Feed,
  isNews,
  listParts,
  type Mirror,
  type Mirrored,
  makeMirror,
  PartlyListed,
  type Renewal,
  statusOf,
} from "./makeMirror.ts"
export { makePageSignIn } from "./makePageSignIn.ts"
export { makeSend, type Send } from "./makeSend.ts"
export {
  Changes,
  Credentials,
  type Document,
  Documents,
  PluginContext,
  Settings,
  Vault,
  Waiting,
} from "./services.ts"
