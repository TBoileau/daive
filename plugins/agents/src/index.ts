import { configurable } from "@daive/sdk/plugin"
import { agents } from "./shared/plugin.ts"

export default configurable(agents, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
