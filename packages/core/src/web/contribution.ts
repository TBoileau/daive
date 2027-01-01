import type { UiContribution } from "@daive/sdk/contracts/ui"
import { Blocks, House } from "lucide-react"
import { CoreMessages } from "../shared/messages.ts"
import { HomePage } from "./home/HomePage.tsx"
import { PluginsPage } from "./plugins/PluginsPage.tsx"

/** What the core itself brings to the interface, declared as anyone else would. */
export const coreContribution = {
  catalogs: [CoreMessages],
  pages: [
    { path: "/", component: HomePage, title: CoreMessages.text("home") },
    { path: "/plugins", component: PluginsPage, title: CoreMessages.text("plugins") },
  ],
  navigation: [
    { label: CoreMessages.text("home"), icon: House, path: "/" },
    { label: CoreMessages.text("plugins"), icon: Blocks, path: "/plugins", category: "tooling" },
  ],
} satisfies UiContribution
