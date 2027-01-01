import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { GitPullRequest } from "lucide-react"
import { PullRequestsMessages } from "../shared/messages.ts"
import { pullRequests } from "../shared/plugin.ts"
import { pullsAtom } from "./client.ts"
import { PullRequestPage } from "./PullRequestPage.tsx"
import { PullRequestsPage } from "./PullRequestsPage.tsx"

const title = PullRequestsMessages.text("pullRequests")

export default defineWebPlugin(pullRequests, {
  catalogs: [PullRequestsMessages],
  pages: [
    { path: "/", component: PullRequestsPage, title },
    { path: "/:id", component: PullRequestPage, title },
  ],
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
