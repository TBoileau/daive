import { Failure } from "@daive/sdk/plugin"
import { codecOf, jsonSchemaOf } from "@daive/sdk/schema"
import type { Action, Contracts } from "@daive/sdk/server"
import type { Schema } from "effect"
import { Effect } from "effect"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { Data } from "../data/makeData.ts"
import type { Workspaces } from "../work/Workspaces.ts"
import type { Offered } from "./AutomationHub.ts"
import { Caller } from "./Caller.ts"
import type { Runs } from "./makeRuns.ts"
import { runnablesIn } from "./runnablesIn.ts"

/** What the tools made from agents and scripts are under: `tool.label_issue`. */
export const toolId = (name: string) => `tool.${name}`

/** One may call another, which may call the first: it must end somewhere. */
const DEEPEST = 4

/** What I promoted to a tool, as an action: calling it runs it to its end, and gives its outputs. */
export const makeTools = ({
  contracts,
  runs,
  data,
  workspaces,
}: {
  readonly contracts: Contracts["Service"]
  readonly runs: Runs
  readonly data: Data
  readonly workspaces: Workspaces
}): Effect.Effect<ReadonlyArray<Offered>> =>
  Effect.gen(function* () {
    const named = yield* data.named
    return (yield* runnablesIn(contracts)).flatMap(({ kind, runnables }) =>
      runnables.flatMap((runnable) => {
        const { tool, name, description, inputs, neverAlone } = runnable
        // Claude is not a person: what only a person may start is no tool.
        if (tool === null || neverAlone !== null) return []
        const run = (given: unknown) =>
          Effect.scoped(
            Effect.gen(function* () {
              const caller = yield* Caller
              const depth = (caller?.depth ?? 0) + 1
              if (depth > DEEPEST) {
                return yield* Failure.of("Too many tools call one another: this one is not run.")
              }
              const at =
                caller ??
                (yield* Effect.acquireRelease(
                  workspaces.enter(null, "none", { name, item: null }),
                  workspaces.leave,
                ))
              const started = yield* runs.start({
                kind,
                runnable,
                by: caller?.by ?? { type: "me" },
                event: null,
                item: caller?.item ?? null,
                // Its schema read it.
                inputs: given as Readonly<Record<string, Schema.Json>>,
                at,
                depth,
              })
              return yield* started.outputs.pipe(Effect.onInterrupt(() => runs.stop(started.id)))
            }),
          )
        const shared = {
          name: tool.name,
          title: { literal: name },
          help: description || name,
          input: codecOf(inputs, named),
          run,
        }
        const action: Action<unknown> =
          tool.effect === "read"
            ? { ...shared, effect: "read" }
            : {
                ...shared,
                effect: "write",
                about: () => Effect.succeed(AutomationsMessages.text("runsTool", { name })),
              }
        return [
          {
            ...{ id: toolId(tool.name), action, digest: runnable.digest },
            input: jsonSchemaOf(inputs, named),
          },
        ]
      }),
    )
  })
