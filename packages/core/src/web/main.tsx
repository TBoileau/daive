import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App.tsx"
import { loadPlugins } from "./plugins/loadPlugins.ts"

const root = document.getElementById("root")
if (root === null) throw new Error("#root is missing from index.html")

const { loaded, idle, failed } = await loadPlugins()
createRoot(root).render(
  <StrictMode>
    <App plugins={loaded} idle={idle} failed={failed} />
  </StrictMode>,
)
