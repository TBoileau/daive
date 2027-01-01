import { defineWebConnector } from "@daive/sdk/web"
import { GitHubMessages } from "../shared/messages.ts"
import { github } from "../shared/plugin.ts"
import { GitHubMark } from "./GitHubMark.tsx"

/** The form of a new GitHub App, filled in with what Daive needs. */
const appPage = (site: string, callback: string) =>
  `${site}/settings/apps/new?${new URLSearchParams({
    url: "http://127.0.0.1",
    "callback_urls[]": callback,
    public: "false",
    webhook_active: "false",
    contents: "write",
    issues: "write",
    pull_requests: "write",
    checks: "read",
    // To read the logs of checks, and to run them again.
    actions: "write",
    statuses: "read",
  })}`

export default defineWebConnector(github, {
  catalogs: [GitHubMessages],
  icon: GitHubMark,
  appPage,
  appHelp: GitHubMessages.text("appHelp"),
  tokenPage: (site) => `${site}/settings/personal-access-tokens/new`,
  tokenHelp: GitHubMessages.text("tokenHelp"),
})
