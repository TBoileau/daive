import { configurable } from "@daive/sdk/plugin"
import { stores } from "./shared/plugin.ts"

export default configurable(stores, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
