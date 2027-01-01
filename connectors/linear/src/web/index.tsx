import { defineWebConnector } from "@daive/sdk/web"
import { LinearMessages } from "../shared/messages.ts"
import { linear } from "../shared/plugin.ts"
import { LinearMark } from "./LinearMark.tsx"

export default defineWebConnector(linear, {
  catalogs: [LinearMessages],
  icon: LinearMark,
  appPage: (site) => `${site}/settings/api/applications/new`,
  appHelp: LinearMessages.text("appHelp"),
  tokenPage: (site) => `${site}/settings/account/security`,
  tokenHelp: LinearMessages.text("tokenHelp"),
})
