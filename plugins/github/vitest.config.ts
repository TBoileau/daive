import { defineConfig } from "vitest/config"

export default defineConfig({ test: { name: "plugin-github", include: ["src/**/*.test.ts"] } })
