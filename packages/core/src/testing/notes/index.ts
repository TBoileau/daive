import { configurable } from "@daive/sdk/plugin"
import { notes } from "./plugin.ts"

export default configurable(notes, {
  server: () => import("./server.ts"),
  web: new URL("./web.tsx", import.meta.url),
})
