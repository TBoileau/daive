import { configurable } from "@daive/sdk/plugin"
import { pullRequests } from "./shared/plugin.ts"

export default configurable(pullRequests, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
