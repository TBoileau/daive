import { configurable } from "@daive/sdk/plugin"
import { linear } from "./shared/plugin.ts"

export default configurable(linear, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
