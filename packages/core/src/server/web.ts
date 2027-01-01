import { join } from "node:path"
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { createServer, type ViteDevServer } from "vite"

const WEB_FOLDER = fileURLToPath(new URL("./web", import.meta.url))
const CACHE_FOLDER = fileURLToPath(new URL("../node_modules/.vite", import.meta.url))

/**
 * Serves the web app from its sources: an edit shows at once. Only this computer reaches it. A
 * port already taken gives the next free one.
 */
export const startWeb = async (port = 8100): Promise<ViteDevServer> => {
  const server = await createServer({
    root: WEB_FOLDER,
    // The config of the project it is started from is not Daive's.
    configFile: false,
    // Vite empties a cache made under another `NODE_ENV`, even one a running server reads.
    cacheDir: join(CACHE_FOLDER, process.env.NODE_ENV ?? "development"),
    plugins: [react(), tailwindcss()],
    server: { host: "127.0.0.1", port },
  })
  return server.listen()
}
