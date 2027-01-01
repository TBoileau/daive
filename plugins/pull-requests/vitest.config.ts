import { defineConfig } from "vitest/config"

export default defineConfig({
  test: { name: "plugin-pull-requests", include: ["src/**/*.test.ts"] },
})
