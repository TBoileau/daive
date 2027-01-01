import { defineWebPlugin } from "@daive/sdk/web"
import { GitHubMessages } from "../shared/messages.ts"
import { github } from "../shared/plugin.ts"
import { GitHubSetup } from "./GitHubSetup.tsx"

export default defineWebPlugin(github, { catalogs: [GitHubMessages], setup: GitHubSetup })
