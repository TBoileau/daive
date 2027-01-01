/**
 * The sentences of Daive (`@daive/sdk/i18n`): the engine is the UI kit's (`@daive/ui/i18n`, no
 * React in it); this entry adds the schemas that let a `Text` cross the wire.
 */
export {
  type AnyCatalog,
  type ArgsOf,
  type Catalog,
  CatalogRegistry,
  copyIssues,
  defineMessages,
  type Formatters,
  formatters,
  isLiteral,
  isTextKey,
  literal,
  type Messages,
  type ParamsOf,
  type TextArgs,
  type TextParams,
  t,
} from "@daive/ui/i18n"
export { Language } from "./Language.ts"
export { Text, TextKey, TextLiteral, TextParam } from "./Text.ts"
