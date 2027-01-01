#!/usr/bin/env node
import { startWeb } from "./server.ts"

/** `daive`: serves the app to this computer, until it is stopped. */
const server = await startWeb()
server.printUrls()
