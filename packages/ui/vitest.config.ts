import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    projects: [
      { test: { name: "ui", include: ["src/**/*.test.{ts,tsx}"] } },
      "./vitest.stories.config.ts",
    ],
  },
})
