import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { Bot } from "lucide-react"
import { AgentsMessages } from "../shared/messages.ts"
import { agents } from "../shared/plugin.ts"
import { AgentPage, NewAgentPage } from "./AgentPage.tsx"
import { AgentsPage } from "./AgentsPage.tsx"
import { agentsAtom } from "./client.ts"

export default defineWebPlugin(agents, {
  catalogs: [AgentsMessages],
  pages: [
    { path: "/", component: AgentsPage, title: AgentsMessages.text("agents") },
    { path: "/+new", component: NewAgentPage, title: AgentsMessages.text("add") },
    { path: "/:id", component: AgentPage, title: AgentsMessages.text("agent") },
  ],
  navigation: [
    {
      label: AgentsMessages.text("agents"),
      icon: Bot,
      category: "automations",
      badge: countBadge(agentsAtom, ({ found }) => found.length),
    },
  ],
})
