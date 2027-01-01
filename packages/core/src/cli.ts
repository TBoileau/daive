#!/usr/bin/env node
import { homedir } from "node:os"
import { join } from "node:path"
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Effect } from "effect"
import { startDaive } from "./server/daive.ts"
import { Keyring } from "./server/vault/Keyring.ts"

/** `daive`: serves the project it is started from to this computer, until it is stopped. */
const main = Effect.gen(function* () {
  const server = yield* startDaive({
    projectFolder: process.cwd(),
    homeFolder: process.env.DAIVE_HOME ?? join(homedir(), ".daive"),
    // As Claude Code finds it.
    claudeFolder: process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"),
    vault: Keyring,
  })
  server.printUrls()
  return yield* Effect.never
})

NodeRuntime.runMain(main.pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
