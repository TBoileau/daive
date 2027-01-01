import { Failure } from "@daive/sdk/plugin"
import { type Contracts, runnableContract } from "@daive/sdk/server"
import { Effect } from "effect"

/** All that can be started, by kind. */
export const runnablesIn = (contracts: Contracts["Service"]) =>
  Effect.flatMap(contracts.sources(runnableContract), (kinds) =>
    Effect.forEach(kinds, (kind) =>
      Effect.map(kind.list, ({ runnables }) => ({ kind, runnables })),
    ),
  )

/** One of them, by its kind: the others are not listed. */
export const runnableAt = Effect.fnUntraced(function* (
  contracts: Contracts["Service"],
  of: string,
  id: string,
) {
  const kind = (yield* contracts.sources(runnableContract)).find((one) => one.id === of)
  const runnable = kind === undefined ? [] : (yield* kind.list).runnables
  const found = runnable.find((one) => one.id === id)
  if (kind === undefined || found === undefined) {
    return yield* Failure.of(`There is no ${of} "${id}".`)
  }
  return { kind, runnable: found }
})
