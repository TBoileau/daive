import type { UiContribution } from "@daive/sdk/contracts/ui"
import { SdkMessages } from "@daive/sdk/web"
import { Blocks, House, Settings } from "lucide-react"
import { CoreMessages } from "../shared/messages.ts"
import { HomePage } from "./home/HomePage.tsx"
import { PluginPage } from "./plugins/PluginPage.tsx"
import { PluginsPage } from "./plugins/PluginsPage.tsx"

import { SettingsPage } from "./settings/SettingsPage.tsx"

/** What the core itself brings to the interface, declared as anyone else would. */
export const coreContribution = {
  catalogs: [CoreMessages, SdkMessages],
  pages: [
    { path: "/", component: HomePage, title: CoreMessages.text("home") },
    { path: "/plugins", component: PluginsPage, title: CoreMessages.text("plugins") },
    { path: "/plugins/:id", component: PluginPage, title: CoreMessages.text("plugins") },
    { path: "/settings", component: SettingsPage, title: CoreMessages.text("settings") },
  ],
  navigation: [
    { label: CoreMessages.text("home"), icon: House, path: "/" },
    { label: CoreMessages.text("plugins"), icon: Blocks, path: "/plugins", category: "tooling" },
    {
      label: CoreMessages.text("settings"),
      icon: Settings,
      path: "/settings",
      category: "tooling",
      order: 200,
    },
  ],
} satisfies UiContribution
