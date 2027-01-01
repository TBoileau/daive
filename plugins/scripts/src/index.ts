import { configurable } from "@daive/sdk/plugin"
import { scripts } from "./shared/plugin.ts"

export default configurable(scripts, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
