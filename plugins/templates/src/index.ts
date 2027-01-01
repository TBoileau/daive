import { configurable } from "@daive/sdk/plugin"
import { templates } from "./shared/plugin.ts"

export default configurable(templates, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
