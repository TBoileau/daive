import type { UiContribution } from "@daive/sdk/contracts/ui"
import { SdkMessages } from "@daive/sdk/web"
import { House } from "lucide-react"
import { CoreMessages } from "../shared/messages.ts"
import { PermissionsPage } from "./automations/PermissionsPage.tsx"
import { HomePage } from "./home/HomePage.tsx"
import { PluginPage } from "./plugins/PluginPage.tsx"
import { LimitsPage } from "./quotas/LimitsPage.tsx"
import { ClaudePage } from "./settings/claude/ClaudePage.tsx"
import { ClaudeMessages } from "./settings/claude/messages.ts"
import { GeneralPage } from "./settings/GeneralPage.tsx"

const words = CoreMessages.text

/** What the core itself brings to the interface, declared as anyone else would. */
export const coreContribution = {
  catalogs: [CoreMessages, ClaudeMessages, SdkMessages],
  pages: [
    { path: "/", component: HomePage, title: words("home") },
    { path: "/settings", component: GeneralPage, title: words("settings") },
    ...["/settings/claude", "/settings/claude/:section"].map((path) => ({
      path,
      component: ClaudePage,
      title: words("claudeCode"),
      frame: "claude",
    })),
    { path: "/settings/permissions", component: PermissionsPage, title: words("agentPermissions") },
    { path: "/settings/limits", component: LimitsPage, title: words("quotas") },
    { path: "/settings/plugins/:id", component: PluginPage, title: words("plugins") },
  ],
  navigation: [{ label: words("home"), icon: House, path: "/" }],
} satisfies UiContribution
