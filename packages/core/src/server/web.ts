import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { Effect } from "effect"
import { createServer, type Plugin, searchForWorkspaceRoot } from "vite"
import { STATE_FOLDER } from "./FileDocuments.ts"
import type { NodeUpgrade } from "./upgradeHandler.ts"
import type { NodeHandler } from "./webHandler.ts"

const WEB_FOLDER = fileURLToPath(new URL("../web", import.meta.url))
const CACHE_FOLDER = fileURLToPath(new URL("../../node_modules/.vite", import.meta.url))

/** The web side of a plugin. */
export interface WebModule {
  readonly id: string
  /** Its path on this computer. */
  readonly file: string
  /** One that does not run still gives its words: its name is shown. */
  readonly runs: boolean
}

const PLUGINS = "virtual:daive/plugins"

/** Gives the page the plugins of the project, and their sources to Tailwind. */
const pluginModules = (modules: () => ReadonlyArray<WebModule>): Plugin => ({
  name: "daive:plugins",
  enforce: "pre",
  resolveId: (id) => (id === PLUGINS ? `\0${PLUGINS}` : undefined),
  load: (id) =>
    id === `\0${PLUGINS}`
      ? `export default [${modules()
          .map(
            ({ id, file, runs }) =>
              `{ id: ${JSON.stringify(id)}, runs: ${runs}, load: () => import(${JSON.stringify(file)}) }`,
          )
          .join(",")}]`
      : undefined,
  configureServer: (server) => {
    server.middlewares.use((request, _response, next) => {
      // Vite keeps what it made once, and a plugin may have been turned on or off since.
      if (request.url?.includes(PLUGINS)) {
        const { moduleGraph } = server.environments.client
        const made = moduleGraph.getModuleById(`\0${PLUGINS}`)
        if (made !== undefined) moduleGraph.invalidateModule(made)
      }
      next()
    })
  },
  transform: (code, id) =>
    // A `<link>` asks for it with a query.
    id.split("?")[0] === join(WEB_FOLDER, "index.css")
      ? [code, ...modules().map(({ file }) => `@source ${JSON.stringify(dirname(file))};`)].join(
          "\n",
        )
      : undefined,
})

/** What answers under `/api/`, on the port of the page. */
const api = (handler: NodeHandler, upgrade: NodeUpgrade): Plugin => ({
  name: "daive:api",
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if (request.url?.startsWith("/api/")) handler(request, response)
      else next()
    })
    // Vite answers its own, which names a protocol of Vite.
    server.httpServer?.on("upgrade", (request, socket, head) => {
      if (request.url?.startsWith("/api/")) upgrade(request, socket, head)
    })
  },
})

/**
 * Serves the web app from its sources, for as long as the scope is open: an edit shows at once.
 * Only this computer reaches it. A port already taken gives the next free one.
 */
export const serveWeb = Effect.fn("serveWeb")(function* (options: {
  readonly port: number
  readonly handler: NodeHandler
  readonly upgrade: NodeUpgrade
  /** All of them, always; whether each one runs, as it is now. */
  readonly modules: () => ReadonlyArray<WebModule>
}) {
  const files = options.modules().map(({ file }) => file)
  return yield* Effect.acquireRelease(
    Effect.promise(async () => {
      const server = await createServer({
        root: WEB_FOLDER,
        // The config of the project it is started from is not Daive's.
        configFile: false,
        // Vite empties a cache made under another `NODE_ENV`, even one a running server reads.
        cacheDir: join(CACHE_FOLDER, process.env.NODE_ENV ?? "development"),
        plugins: [
          pluginModules(options.modules),
          react(),
          tailwindcss(),
          api(options.handler, options.upgrade),
        ],
        // One of each, wherever a plugin is installed: they hold what the whole page shares.
        resolve: { dedupe: ["react", "react-dom", "effect", "@daive/ui", "@daive/sdk"] },
        optimizeDeps: { entries: [join(WEB_FOLDER, "index.html"), ...files] },
        server: {
          host: "127.0.0.1",
          port: options.port,
          fs: {
            allow: [searchForWorkspaceRoot(WEB_FOLDER), ...files.map((file) => dirname(file))],
            deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", `**/${STATE_FOLDER}/**`],
          },
        },
      })
      return server.listen()
    }),
    (server) => Effect.promise(() => server.close()),
  )
})
