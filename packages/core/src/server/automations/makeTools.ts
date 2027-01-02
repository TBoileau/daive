import { codecOf, jsonSchemaOf } from "@daive/sdk/schema"
import type { Action, Contracts } from "@daive/sdk/server"
import type { Schema } from "effect"
import { Effect } from "effect"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { Data } from "../data/makeData.ts"
import type { Offered } from "./AutomationHub.ts"
import type { RunnerOf } from "./makeRunner.ts"
import type { Runs } from "./makeRuns.ts"
import { runnablesIn } from "./runnablesIn.ts"

/** What the tools made from agents and scripts are under: `tool.label_issue`. */
export const toolId = (name: string) => `tool.${name}`

/** What a runnable is, whatever its name as a tool. */
export const startsOf = (kind: string, id: string) => `${kind}/${id}`

/** What I promoted to a tool, as an action: calling it runs it to its end, and gives its outputs. */
export const makeTools = ({
  contracts,
  runs,
  runner,
  data,
}: {
  readonly contracts: Contracts["Service"]
  readonly runs: Runs
  readonly runner: RunnerOf
  readonly data: Data
}): Effect.Effect<ReadonlyArray<Offered>> =>
  Effect.gen(function* () {
    const named = yield* data.named
    const kinds = yield* runnablesIn(contracts)
    const names = kinds.flatMap(({ runnables }) => runnables.map(({ tool }) => tool?.name))
    return kinds.flatMap(({ kind, runnables }) =>
      runnables.flatMap((runnable) => {
        const { tool, name, description, inputs, neverAlone } = runnable
        // Claude is not a person: what only a person may start is no tool.
        if (tool === null || neverAlone !== null) return []
        // Two files of one name, from a pull: nobody could say which one is called.
        if (names.indexOf(tool.name) !== names.lastIndexOf(tool.name)) return []
        const launch = (given: unknown) =>
          // Its schema read it.
          runner.start(kind, runnable, given as Readonly<Record<string, Schema.Json>>)
        const run = (given: unknown) =>
          launch(given).pipe(
            Effect.flatMap(({ id, outputs }) =>
              outputs.pipe(Effect.onInterrupt(() => runs.stop(id))),
            ),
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
            ...{ id: toolId(tool.name), action, launch, digest: runnable.digest },
            starts: startsOf(kind.id, runnable.id),
            from: AutomationsMessages.text("tools"),
            input: jsonSchemaOf(inputs, named),
          },
        ]
      }),
    )
  })
