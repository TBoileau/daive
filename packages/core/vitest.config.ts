import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    // Each test of the server starts a whole Daive, and its page is built on the way.
    testTimeout: 30_000,
    name: "core",
    include: ["src/**/*.test.{ts,tsx}"],
  },
})
