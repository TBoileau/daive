import { type Contracts, runnableContract } from "@daive/sdk/server"
import { Effect } from "effect"

/** All that can be started, by kind. */
export const runnablesIn = (contracts: Contracts["Service"]) =>
  Effect.flatMap(contracts.sources(runnableContract), (kinds) =>
    Effect.forEach(kinds, (kind) =>
      Effect.map(kind.list, ({ runnables }) => ({ kind, runnables })),
    ),
  )
