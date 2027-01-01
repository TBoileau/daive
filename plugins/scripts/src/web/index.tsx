import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { SquareTerminal } from "lucide-react"
import { ScriptsMessages } from "../shared/messages.ts"
import { scripts } from "../shared/plugin.ts"
import { scriptsAtom } from "./client.ts"
import { NewScriptPage, ScriptPage } from "./ScriptPage.tsx"
import { ScriptsPage } from "./ScriptsPage.tsx"

export default defineWebPlugin(scripts, {
  catalogs: [ScriptsMessages],
  pages: [
    { path: "/", component: ScriptsPage, title: ScriptsMessages.text("scripts") },
    { path: "/+new", component: NewScriptPage, title: ScriptsMessages.text("add"), layout: "fill" },
    { path: "/:id", component: ScriptPage, title: ScriptsMessages.text("script"), layout: "fill" },
  ],
  navigation: [
    {
      label: ScriptsMessages.text("scripts"),
      icon: SquareTerminal,
      category: "automations",
      badge: countBadge(scriptsAtom, ({ found }) => found.length),
    },
  ],
})
