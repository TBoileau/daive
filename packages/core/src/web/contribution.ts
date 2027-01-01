import type { UiContribution } from "@daive/sdk/contracts/ui"
import {
  countBadge,
  defineWebPlugin,
  RunnableMessages,
  SdkMessages,
  workspacesAtom,
  workTemplates,
} from "@daive/sdk/web"
import { HOME_HREF, WorkTemplatesMessages } from "@daive/sdk/work"
import { Braces, FolderGit2, House, Variable } from "lucide-react"
import { DataMessages } from "../shared/dataMessages.ts"
import { CoreMessages } from "../shared/messages.ts"
import { work as workPlugin } from "../shared/work.ts"
import { WorkMessages } from "../shared/workMessages.ts"
import { PermissionsPage } from "./automations/PermissionsPage.tsx"
import { schemasAtom, variablesAtom } from "./data/client.ts"
import { SchemaPage } from "./data/SchemaPage.tsx"
import { SchemasPage } from "./data/SchemasPage.tsx"
import { VariablesPage } from "./data/VariablesPage.tsx"
import { waitingAtom } from "./home/client.ts"
import { HomePage } from "./home/HomePage.tsx"
import { PluginPage } from "./plugins/PluginPage.tsx"
import { LimitsPage } from "./quotas/LimitsPage.tsx"
import { ClaudePage } from "./settings/claude/ClaudePage.tsx"
import { ClaudeMessages } from "./settings/claude/messages.ts"
import { GeneralPage } from "./settings/GeneralPage.tsx"
import {
  AutomationSettingsPage,
  SessionSettingsPage,
  WorkSettingsPage,
} from "./settings/PartSettingsPages.tsx"
import { TemplatesPage } from "./settings/TemplatesPage.tsx"
import { viewsSection } from "./work/viewsSection.ts"
import { WorkspacePage } from "./work/WorkspacePage.tsx"
import { WorkspacesPage } from "./work/WorkspacesPage.tsx"
import { WorktreesTemplate } from "./work/Worktrees.tsx"

const words = CoreMessages.text
const work = WorkMessages.text
const data = DataMessages.text

/** What draws the templates of any store and of what runs. */
export const workWeb = defineWebPlugin(workPlugin, {
  templates: { ...workTemplates, worktrees: WorktreesTemplate },
})

/** What the core itself brings to the interface, declared as anyone else would. */
export const coreContribution = {
  catalogs: [
    CoreMessages,
    ClaudeMessages,
    SdkMessages,
    RunnableMessages,
    WorkMessages,
    DataMessages,
    WorkTemplatesMessages,
  ],
  pages: [
    { path: HOME_HREF, component: HomePage, title: words("home") },
    { path: "/settings", component: GeneralPage, title: words("settings") },
    ...["/settings/claude", "/settings/claude/:section"].map((path) => ({
      path,
      component: ClaudePage,
      title: words("claudeCode"),
      frame: "claude",
    })),
    { path: "/settings/permissions", component: PermissionsPage, title: words("agentPermissions") },
    { path: "/settings/templates", component: TemplatesPage, title: words("templates") },
    { path: "/settings/limits", component: LimitsPage, title: words("quotas") },
    {
      path: "/settings/automations",
      component: AutomationSettingsPage,
      title: words("runSettings"),
    },
    { path: "/settings/workspaces", component: WorkSettingsPage, title: work("settings") },
    { path: "/settings/sessions", component: SessionSettingsPage, title: words("sessions") },
    { path: "/workspaces", component: WorkspacesPage, title: work("workspaces") },
    { path: "/workspaces/:id", component: WorkspacePage, title: work("workspaces") },
    { path: "/schemas", component: SchemasPage, title: data("schemas") },
    { path: "/schemas/:name", component: SchemaPage, title: data("schemas") },
    { path: "/variables", component: VariablesPage, title: data("variables") },
    { path: "/settings/plugins/:id", component: PluginPage, title: words("plugins") },
    { path: "/settings/connectors/:id", component: PluginPage, title: words("connectors") },
  ],
  navigation: [
    {
      label: words("home"),
      icon: House,
      path: HOME_HREF,
      badge: countBadge(
        waitingAtom,
        (waiting) => waiting.reduce((sum, { items }) => sum + items.length, 0),
        "waiting",
      ),
    },
    {
      ...{ label: work("workspaces"), icon: FolderGit2, path: "/workspaces" },
      ...{ category: "work", order: 10 },
      badge: countBadge(workspacesAtom, ({ workspaces }) => workspaces.length),
    },
    {
      ...{ label: data("schemas"), icon: Braces, path: "/schemas", category: "knowledge" },
      badge: countBadge(schemasAtom, ({ schemas }) => schemas.length),
    },
    {
      ...{ label: data("variables"), icon: Variable, path: "/variables" },
      ...{ category: "knowledge", order: 110 },
      badge: countBadge(variablesAtom, ({ variables }) => variables.length),
    },
  ],
  navigationSections: [viewsSection],
} satisfies UiContribution
