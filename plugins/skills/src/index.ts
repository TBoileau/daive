import { configurable } from "@daive/sdk/plugin"
import { skills } from "./shared/plugin.ts"

export default configurable(skills, {
  server: () => import("./server/index.ts"),
  web: new URL("./web/index.tsx", import.meta.url),
})
