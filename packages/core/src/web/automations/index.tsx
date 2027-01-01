import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { History, Radio, Webhook } from "lucide-react"
import { automations } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { ToolMessages } from "../../shared/tools.ts"
import { eventsAtom, hooksAtom, runsAtom } from "./client.ts"
import { EventsPage } from "./EventsPage.tsx"
import { HookPage, NewHookPage } from "./HookPage.tsx"
import { HooksPage } from "./HooksPage.tsx"
import { RunPage } from "./RunPage.tsx"
import { RunsPage } from "./RunsPage.tsx"
import { automationsTemplates } from "./templates.tsx"

const words = AutomationsMessages.text

/** What starts by itself, what happened and what ran: the core has them, as any plugin would. */
export const automationsWeb = defineWebPlugin(automations, {
  catalogs: [AutomationsMessages, ToolMessages],
  templates: automationsTemplates,
  pages: [
    { path: "/hooks", component: HooksPage, title: words("hooks") },
    { path: "/hooks/+new", component: NewHookPage, title: words("newHook") },
    { path: "/hooks/:id", component: HookPage, title: words("hooks") },
    { path: "/runs", component: RunsPage, title: words("runs") },
    { path: "/runs/:id", component: RunPage, title: words("runs") },
    { path: "/events", component: EventsPage, title: words("events") },
  ],
  navigation: [
    {
      ...{ label: words("hooks"), icon: Webhook, path: "/hooks", order: 200 },
      badge: countBadge(hooksAtom, ({ hooks }) => hooks.length),
    },
    {
      ...{ label: words("events"), icon: Radio, path: "/events", order: 210 },
      badge: countBadge(eventsAtom, ({ events }) => events.length),
    },
    {
      ...{ label: words("runs"), icon: History, path: "/runs", order: 220 },
      badge: countBadge(runsAtom, (runs) => runs.length),
    },
  ].map((entry) => ({ ...entry, category: "automations" as const })),
})
