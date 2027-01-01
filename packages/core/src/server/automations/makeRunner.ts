import { Failure } from "@daive/sdk/plugin"
import { readValue } from "@daive/sdk/schema"
import { type Contracts, type RunnableKind, Runner } from "@daive/sdk/server"
import type { Runnable } from "@daive/sdk/work"
import { Effect, Result, type Schema } from "effect"
import { runHref } from "../../shared/automations.ts"
import type { Data } from "../data/makeData.ts"
import type { Workspaces } from "../work/Workspaces.ts"
import { Caller } from "./Caller.ts"
import type { Runs } from "./makeRuns.ts"
import { runnablesIn } from "./runnablesIn.ts"

/** One may start another, which may start the first: it must end somewhere. */
const DEEPEST = 4

/** Starts what a plugin or a tool asks for, in the name of who asks. */
export const makeRunner = ({
  contracts,
  runs,
  data,
  workspaces,
}: {
  readonly contracts: Contracts["Service"]
  readonly runs: Runs
  readonly data: Data
  readonly workspaces: Workspaces
}) => {
  const start = Effect.fn("runner.start")(function* (
    kind: RunnableKind,
    runnable: Runnable,
    /** As its schema reads them. */
    inputs: Readonly<Record<string, Schema.Json>>,
  ) {
    const caller = yield* Caller
    // Only a person starts it, and a session or a run is none.
    if (caller !== null && runnable.neverAlone !== null) {
      return yield* new Failure({ reason: runnable.neverAlone })
    }
    const depth = caller === null ? 0 : caller.depth + 1
    if (depth > DEEPEST) {
      return yield* Failure.of("Too many of them start one another: this one is not run.")
    }
    return yield* runs.start({
      ...{ kind, runnable, inputs, depth, event: null },
      by: caller?.by ?? { type: "me" },
      item: caller?.item ?? null,
      at: caller ?? (yield* workspaces.enter(null, "none", { name: runnable.name, item: null })),
    })
  })
  return {
    start,
    service: Runner.of({
      start: Effect.fnUntraced(function* (asked) {
        const found = (yield* runnablesIn(contracts)).find(({ kind }) => kind.id === asked.kind)
        const runnable = found?.runnables.find(({ id }) => id === asked.id)
        if (found === undefined || runnable === undefined) {
          return yield* Failure.of(`There is no ${asked.kind} "${asked.id}".`)
        }
        const inputs = readValue(runnable.inputs, asked.inputs, yield* data.named)
        if (Result.isFailure(inputs)) return yield* inputs.failure
        const { id, outputs } = yield* start(found.kind, runnable, inputs.success)
        return { href: runHref(id), outputs }
      }),
    }),
  }
}
export type RunnerOf = ReturnType<typeof makeRunner>
