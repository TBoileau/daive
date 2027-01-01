import { literal } from "@daive/sdk/i18n"
import { configurable, definePlugin, Failure, writes } from "@daive/sdk/plugin"
import { defineServerPlugin, Runner } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"

/** A plugin that starts the tasks of another one. */
export const starter = definePlugin("starter", {
  name: literal("Starter"),
  description: literal("Starts what the notes have."),
  rpcs: RpcGroup.make(
    Rpc.make("Start", {
      payload: { id: Schema.String, inputs: Schema.Record(Schema.String, Schema.Json) },
      success: Schema.Json,
      error: Failure,
    }).pipe(writes("Starts a task and gives its outputs.")),
  ),
})

export default configurable(starter, {
  server: async () => ({
    default: defineServerPlugin(starter, () =>
      starter.rpcs.toLayer(
        Effect.map(Runner, (runner) => ({
          Start: ({ id, inputs }) =>
            Effect.flatMap(runner.start({ kind: "task", id, inputs }), ({ outputs }) => outputs),
        })),
      ),
    ),
  }),
})
