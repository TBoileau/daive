import { fileURLToPath } from "node:url"
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** Another Chromium than Playwright's own, by the path of its program. */
const executablePath = process.env.DAIVE_CHROMIUM

const theme = process.env.DAIVE_THEME ?? "light"

/** Every story rendered in a browser: it mounts, its interactions pass, axe finds nothing. */
export default defineConfig({
  root: at("./"),
  plugins: [
    storybookTest({
      configDir: at("./.storybook"),
      storybookScript: "pnpm storybook --no-open",
      initialGlobals: { theme },
    }),
  ],
  // Found one by one otherwise, each reloading the page in the middle of the tests.
  optimizeDeps: {
    include: [
      "@dagrejs/dagre",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "@xyflow/react",
      "cmdk",
      "d3-force",
      "diff",
      "monaco-editor/editor",
      "react-markdown",
      "remark-gfm",
    ],
  },
  test: {
    name: "stories",
    browser: {
      enabled: true,
      headless: true,
      viewport: { width: 1280, height: 800 },
      provider: playwright({
        ...(executablePath === undefined ? {} : { launchOptions: { executablePath } }),
        // Still: axe never reads a contrast in the middle of a fade.
        contextOptions: { reducedMotion: "reduce" },
      }),
      instances: [{ browser: "chromium" }],
    },
  },
})
