import { defineConfig } from "vitest/config"

export default defineConfig({ test: { name: "connector-github", include: ["src/**/*.test.ts"] } })
