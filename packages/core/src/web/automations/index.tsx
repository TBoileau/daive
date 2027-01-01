import { defineWebPlugin } from "@daive/sdk/web"
import { Bot, History, Radio, ScrollText, ShieldCheck } from "lucide-react"
import { automations } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { AgentPage, ScriptPage } from "./AutomationPage.tsx"
import { AgentsPage, ScriptsPage } from "./AutomationsPage.tsx"
import { EventsPage } from "./EventsPage.tsx"
import { PermissionsPage } from "./PermissionsPage.tsx"
import { RunPage } from "./RunPage.tsx"
import { RunsPage } from "./RunsPage.tsx"

const words = AutomationsMessages.text

/** The pages of the agents and the scripts: the core has them, as any plugin would. */
export const automationsWeb = defineWebPlugin(automations, {
  catalogs: [AutomationsMessages],
  pages: [
    { path: "/agents", component: AgentsPage, title: words("agents") },
    { path: "/agents/:name", component: AgentPage, title: words("agents") },
    { path: "/scripts", component: ScriptsPage, title: words("scripts") },
    { path: "/scripts/:name", component: ScriptPage, title: words("scripts") },
    { path: "/runs", component: RunsPage, title: words("runs") },
    { path: "/runs/:id", component: RunPage, title: words("runs") },
    { path: "/events", component: EventsPage, title: words("events") },
    { path: "/permissions", component: PermissionsPage, title: words("permissions") },
  ],
  navigation: [
    { label: words("agents"), icon: Bot, path: "/agents" },
    { label: words("scripts"), icon: ScrollText, path: "/scripts", order: 110 },
    { label: words("runs"), icon: History, path: "/runs", order: 120 },
    { label: words("events"), icon: Radio, path: "/events", order: 130 },
    { label: words("permissions"), icon: ShieldCheck, path: "/permissions", order: 140 },
  ].map((entry) => ({ ...entry, category: "automations" as const })),
})
