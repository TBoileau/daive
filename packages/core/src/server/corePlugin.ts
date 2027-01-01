import type { Text } from "@daive/sdk/i18n"
import { defineServerPlugin } from "@daive/sdk/server"
import { Effect } from "effect"
import { core } from "../shared/core.ts"
import type { ChangeHub } from "./ChangeHub.ts"
import type { StartedPlugin } from "./Plugins.ts"

/** What the core answers to its own pages, given what it started. */
export const corePlugin = (
  hub: ChangeHub["Service"],
  plugins: ReadonlyArray<StartedPlugin>,
  configProblem: Text | null,
) =>
  defineServerPlugin(core, () =>
    core.rpcs.toLayer({
      ListPlugins: () =>
        Effect.succeed({
          configProblem,
          plugins: plugins.map(({ entry: { plugin }, problem }) => ({
            id: plugin.id,
            name: plugin.name,
            description: plugin.description,
            problem,
          })),
        }),
      WatchChanges: () => hub.changes,
    }),
  )
