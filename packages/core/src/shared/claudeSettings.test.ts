import { assert, describe, it } from "@effect/vitest"
import { isSecretEnv, isSecretEnvName } from "./claudeSettings.ts"

describe("isSecretEnvName", () => {
  it("knows the names of keys, tokens and passwords", () => {
    for (const name of [
      "ANTHROPIC_API_KEY",
      "ANTHROPIC_AUTH_TOKEN",
      "GITHUB_TOKEN",
      "AWS_SECRET_ACCESS_KEY",
      "DB_PASSWORD",
      "SECRET_KEY_BASE",
      "apiKey",
      "npm-token",
      "PGPASSWORD",
      "MYSQL_PWD",
      "DB_PASS",
      "GITHUB_PAT",
      "ANTHROPIC_CUSTOM_HEADERS",
    ]) {
      assert.isTrue(isSecretEnvName(name), name)
    }
  })

  it("leaves counts, times and switches readable", () => {
    for (const name of [
      "MAX_THINKING_TOKENS",
      "CLAUDE_CODE_MAX_OUTPUT_TOKENS",
      "MAX_MCP_OUTPUT_TOKENS",
      "CLAUDE_CODE_API_KEY_HELPER_TTL_MS",
      "DEBUG",
      "MONKEY_BUSINESS",
      "KEYBOARD_LAYOUT",
      "PATH",
    ]) {
      assert.isFalse(isSecretEnvName(name), name)
    }
  })

  it("is not all: an address may hold a password", () => {
    assert.isTrue(isSecretEnv("DATABASE_URL", "postgres://me:hunter2@localhost/db"))
    assert.isFalse(isSecretEnv("ANTHROPIC_BASE_URL", "https://localhost:8080/v1"))
  })
})
