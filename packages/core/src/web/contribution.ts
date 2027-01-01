import type { UiContribution } from "@daive/sdk/contracts/ui"
import { House } from "lucide-react"
import { HomePage } from "./home/HomePage.tsx"
import { CoreMessages } from "./messages.ts"

/** What the core itself brings to the interface, declared as anyone else would. */
export const coreContribution = {
  pages: [{ path: "/", component: HomePage, title: CoreMessages.text("home") }],
  navigation: [{ label: CoreMessages.text("home"), icon: House, path: "/" }],
} satisfies UiContribution
