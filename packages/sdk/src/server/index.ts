/** The server side of a plugin (`@daive/sdk/server`). It runs in Node, never in the page. */

export { slugOf } from "../work/words.ts"
export { allPages, keptAWhile, type PageOf } from "./asking.ts"
export { type Action, Actions, Events, type Happened } from "./automation.ts"
export { type Contract, Contracts, defineContract } from "./Contracts.ts"
export {
  defineServerPlugin,
  type PluginApp,
  type PluginRequest,
  type PluginServices,
  type ServerPlugin,
  type StartedPlugin,
} from "./defineServerPlugin.ts"
export { type Headed, headedFormat } from "./headedFormat.ts"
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
export { type FileFormat, openFiles, openJsonFiles } from "./projectFiles.ts"
export { quoted } from "./quoted.ts"
export {
  foundIn,
  type Person,
  type ReferenceKind,
  referenceContract,
  servePeople,
  serveReferences,
} from "./references.ts"
export { type RunnableFilesOptions, serveRunnableFiles } from "./runnableFiles.ts"
export {
  Changes,
  ClaudeFolders,
  Credentials,
  type Document,
  Documents,
  type FileFolder,
  type HearAnswer,
  PluginContext,
  type ProjectFile,
  ProjectFiles,
  Runner,
  Settings,
  type StartedRun,
  Vault,
  Waiting,
} from "./services.ts"
export { type SubjectKind, serveSubjects, subjectContract } from "./subjects.ts"
export { type ServedTemplates, serveTemplates, templateContract } from "./templates.ts"
export {
  type ClaudeJob,
  type RuleKind,
  type RunContext,
  type RunEvent,
  type RunnableKind,
  ruleKindContract,
  runnableContract,
  type ServedStore,
  serveRuleKind,
  serveRunnables,
  serveStore,
  storeContract,
  type WorkItem,
} from "./work.ts"
