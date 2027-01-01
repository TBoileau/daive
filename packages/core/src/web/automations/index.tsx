import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { Bot, History, Radio, ScrollText } from "lucide-react"
import { type AutomationKind, automations } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { ToolMessages } from "../../shared/tools.ts"
import { AgentPage, ScriptPage } from "./AutomationPage.tsx"
import { AgentsPage, ScriptsPage } from "./AutomationsPage.tsx"
import { automationsAtom, eventsAtom, runsAtom } from "./client.ts"
import { EventsPage } from "./EventsPage.tsx"
import { RunPage } from "./RunPage.tsx"
import { RunsPage } from "./RunsPage.tsx"

const words = AutomationsMessages.text
const filesOf = (kind: AutomationKind) =>
  countBadge(
    automationsAtom,
    ({ automations }) => automations.filter((one) => one.kind === kind).length,
  )

/** The pages of the agents and the scripts: the core has them, as any plugin would. */
export const automationsWeb = defineWebPlugin(automations, {
  catalogs: [AutomationsMessages, ToolMessages],
  pages: [
    { path: "/agents", component: AgentsPage, title: words("agents") },
    { path: "/agents/:name", component: AgentPage, title: words("agents") },
    { path: "/scripts", component: ScriptsPage, title: words("scripts") },
    { path: "/scripts/:name", component: ScriptPage, title: words("scripts") },
    { path: "/runs", component: RunsPage, title: words("runs") },
    { path: "/runs/:id", component: RunPage, title: words("runs") },
    { path: "/events", component: EventsPage, title: words("events") },
  ],
  navigation: [
    { label: words("agents"), icon: Bot, path: "/agents", badge: filesOf("agent") },
    {
      label: words("scripts"),
      icon: ScrollText,
      path: "/scripts",
      order: 110,
      badge: filesOf("script"),
    },
    {
      label: words("runs"),
      icon: History,
      path: "/runs",
      order: 120,
      badge: countBadge(runsAtom, (runs) => runs.length),
    },
    {
      label: words("events"),
      icon: Radio,
      path: "/events",
      order: 130,
      badge: countBadge(eventsAtom, ({ events }) => events.length),
    },
  ].map((entry) => ({ ...entry, category: "automations" as const })),
})
