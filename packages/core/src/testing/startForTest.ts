import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { NodeServices } from "@effect/platform-node"
import { Effect, Exit, Layer, Scope } from "effect"
import { FetchHttpClient } from "effect/http"
import {
  type Rpc,
  RpcClient,
  type RpcClientError,
  type RpcGroup,
  RpcSerialization,
} from "effect/rpc"
import type { ClaudeCode } from "../server/claude/ClaudeCode.ts"
import { startDaive } from "../server/daive.ts"
import { FakeClaude } from "./FakeClaude.ts"
import { makeFileVault } from "./FileVault.ts"

/** The sample plugin, as a config imports it. */
export const NOTES = JSON.stringify(new URL("./notes/index.ts", import.meta.url).href)

/** A project folder of its own, gone with `remove`. */
export const makeProject = async () => {
  const projectFolder = await mkdtemp(join(tmpdir(), "daive-"))
  return { projectFolder, remove: () => rm(projectFolder, { recursive: true, force: true }) }
}

/** Starts Daive on a project, whose config is `config`, for the time of `use`. */
export const withDaive = async (
  projectFolder: string,
  config: string | null,
  use: (url: string) => Promise<void>,
  claude: Layer.Layer<ClaudeCode> = FakeClaude,
) => {
  if (config !== null) await writeFile(join(projectFolder, "daive.config.ts"), config)
  const scope = Scope.makeUnsafe()
  try {
    const server = await startDaive({
      projectFolder,
      homeFolder: join(projectFolder, "home"),
      claudeFolder: join(projectFolder, "claude"),
      vault: makeFileVault(join(projectFolder, "home/credentials")),
      port: 0,
      claude,
    }).pipe(Scope.provide(scope), Effect.provide(NodeServices.layer), Effect.runPromise)
    const { local = [], network = [] } = server.resolvedUrls ?? {}
    if (network.length > 0) throw new Error(`Daive answers to the network: ${network}`)
    await use(local[0] ?? "")
  } finally {
    await Effect.runPromise(Scope.close(scope, Exit.void))
  }
}

/** Asks a plugin of the Daive at `url`, as its page does. */
export const ask = <Rpcs extends Rpc.Any, A, E>(
  url: string,
  plugin: { readonly id: string; readonly rpcs: RpcGroup.RpcGroup<Rpcs> },
  use: (client: RpcClient.RpcClient<Rpcs, RpcClientError.RpcClientError>) => Effect.Effect<A, E>,
): Promise<A> => {
  const fetching = FetchHttpClient.layer.pipe(
    Layer.provideMerge(
      Layer.succeed(FetchHttpClient.RequestInit, { headers: { origin: url.slice(0, -1) } }),
    ),
  )
  const protocol = RpcClient.layerProtocolHttp({ url: `${url}api/rpc/${plugin.id}` }).pipe(
    Layer.provide([fetching, RpcSerialization.layerNdjson]),
  )
  return RpcClient.make(plugin.rpcs).pipe(
    Effect.flatMap(use),
    Effect.provide(protocol),
    Effect.scoped,
    // `Rpcs` is open here: that it asks for no middleware cannot be seen, and none is offered.
    (asked) => Effect.runPromise(asked as Effect.Effect<A, E>),
  )
}
