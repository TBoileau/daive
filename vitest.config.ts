import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    projects: [
      { test: { name: "sdk", root: "packages/sdk", include: ["src/**/*.test.ts"] } },
      { test: { name: "ui", root: "packages/ui", include: ["src/**/*.test.{ts,tsx}"] } },
      // The stories, each in a real browser: `packages/ui/vitest.stories.config.ts`.
      "packages/ui/vitest.stories.config.ts",
    ],
  },
})
