import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { CircleDot } from "lucide-react"
import { isOpen } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { issues } from "../shared/plugin.ts"
import { issuesAtom } from "./client.ts"
import { IssuePage } from "./IssuePage.tsx"
import { IssuesPage } from "./IssuesPage.tsx"
import { IssuesSetup } from "./IssuesSetup.tsx"

export default defineWebPlugin(issues, {
  catalogs: [IssuesMessages],
  pages: [
    { path: "/", component: IssuesPage, title: IssuesMessages.text("issues") },
    { path: "/:id", component: IssuePage, title: IssuesMessages.text("issues") },
  ],
  navigation: [
    {
      label: IssuesMessages.text("issues"),
      icon: CircleDot,
      category: "work",
      badge: countBadge(
        issuesAtom,
        ({ issues }) => issues.filter(({ state }) => isOpen(state.type)).length,
      ),
    },
  ],
  setup: IssuesSetup,
})
