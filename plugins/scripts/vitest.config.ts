import { defineConfig } from "vitest/config"

export default defineConfig({ test: { name: "plugin-scripts", include: ["src/**/*.test.ts"] } })
