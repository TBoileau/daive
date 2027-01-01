import type { Text } from "@daive/ui/i18n"
import type { UiContribution } from "../contracts/ui/index.ts"
import type { AnyPlugin, connectionRpcs, Plugin } from "../plugin/index.ts"
import { pluginClient } from "./client.ts"

/** What the page of a connector says that is its own. */
export interface ConnectorLook
  extends Required<Pick<UiContribution, "catalogs" | "icon">>,
    Pick<UiContribution, "templates"> {
  /** Where its app is created, given the address of the service and the callback. */
  readonly appPage: (site: string, callback: string) => string
  readonly appHelp: Text
  /** Where its token is made. */
  readonly tokenPage: (site: string) => string
  readonly tokenHelp: Text
}

export type Connector = AnyPlugin & {
  readonly options: Plugin["options"]
  readonly rpcs: typeof connectionRpcs
}

/** What its page asks its server side. */
export const connectorAtoms = (connector: Connector) => {
  const { query, mutation } = pluginClient(connector)
  return {
    connection: query("ReadConnection", undefined),
    startSignIn: mutation("StartSignIn"),
    finishSignIn: mutation("FinishSignIn"),
    connectWithToken: mutation("ConnectWithToken"),
    disconnect: mutation("Disconnect"),
  }
}
export type ConnectorAtoms = ReturnType<typeof connectorAtoms>

/** Where a connector is set up. */
export const connectorHref = (id: string) => `/settings/connectors/${id}`
