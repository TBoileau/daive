import { configurable } from "@daive/sdk/plugin"
import { github } from "./shared/plugin.ts"

export default configurable(github, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
