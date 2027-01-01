import { configurable } from "@daive/sdk/plugin"
import { issues } from "./shared/plugin.ts"

export default configurable(issues, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
