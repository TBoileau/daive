import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { CircleDot } from "lucide-react"
import { isOpen } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { issues } from "../shared/plugin.ts"
import { issuesAtom } from "./client.ts"
import { IssuePage } from "./IssuePage.tsx"
import { IssuesPage } from "./IssuesPage.tsx"
import { IssuesSetup } from "./IssuesSetup.tsx"
import { Dependencies } from "./templates/Dependencies.tsx"
import { IssueDetail } from "./templates/IssueDetail.tsx"
import { IssueList } from "./templates/IssueList.tsx"
import { LiveIssue } from "./templates/LiveIssue.tsx"
import { Progress } from "./templates/Progress.tsx"
import { QuickNote } from "./templates/QuickNote.tsx"

export default defineWebPlugin(issues, {
  catalogs: [IssuesMessages],
  pages: [
    { path: "/", component: IssuesPage, title: IssuesMessages.text("issues") },
    { path: "/:id", component: IssuePage, title: IssuesMessages.text("issues") },
  ],
  templates: {
    list: IssueList,
    detail: IssueDetail,
    live: LiveIssue,
    progress: Progress,
    dependencies: Dependencies,
    note: QuickNote,
  },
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
