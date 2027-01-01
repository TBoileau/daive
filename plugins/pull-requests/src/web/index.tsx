import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { GitPullRequest } from "lucide-react"
import { PullRequestsMessages } from "../shared/messages.ts"
import { pullRequests } from "../shared/plugin.ts"
import { pullsAtom } from "./client.ts"
import { PullRequestPage } from "./PullRequestPage.tsx"
import { PullRequestsPage } from "./PullRequestsPage.tsx"
import { LiveChecks } from "./templates/LiveChecks.tsx"
import { LivePull } from "./templates/LivePull.tsx"
import { PullDetail } from "./templates/PullDetail.tsx"
import { PullList } from "./templates/PullList.tsx"
import { Stack } from "./templates/Stack.tsx"
import { Thread } from "./templates/Thread.tsx"

const title = PullRequestsMessages.text("pullRequests")

export default defineWebPlugin(pullRequests, {
  catalogs: [PullRequestsMessages],
  pages: [
    { path: "/", component: PullRequestsPage, title },
    { path: "/:id", component: PullRequestPage, title },
  ],
  templates: {
    list: PullList,
    detail: PullDetail,
    live: LivePull,
    checks: LiveChecks,
    stack: Stack,
    thread: Thread,
  },
  navigation: [
    {
      label: title,
      icon: GitPullRequest,
      category: "work",
      order: 110,
      badge: countBadge(
        pullsAtom,
        ({ pulls }) => pulls.filter(({ state }) => state === "open").length,
      ),
    },
  ],
})
