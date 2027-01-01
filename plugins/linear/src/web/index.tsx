import { defineWebPlugin } from "@daive/sdk/web"
import { LinearMessages } from "../shared/messages.ts"
import { linear } from "../shared/plugin.ts"
import { CallbackPage } from "./CallbackPage.tsx"
import { LinearSetup } from "./LinearSetup.tsx"

export default defineWebPlugin(linear, {
  catalogs: [LinearMessages],
  pages: [{ path: "/callback", component: CallbackPage, title: LinearMessages.text("signingIn") }],
  setup: LinearSetup,
})
