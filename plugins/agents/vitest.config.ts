import { defineConfig } from "vitest/config"

export default defineConfig({ test: { name: "plugin-agents", include: ["src/**/*.test.ts"] } })
