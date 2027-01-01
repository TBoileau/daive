import type { Text } from "@daive/sdk/i18n"
import { defineServerPlugin } from "@daive/sdk/server"
import { Clock, Effect, Exit } from "effect"
import { core } from "../shared/core.ts"
import type { ChangeHub } from "./ChangeHub.ts"
import type { ClaudeCode } from "./claude/ClaudeCode.ts"
import type { StartedPlugin } from "./Plugins.ts"
import type { SettingsStore } from "./settings/SettingsStore.ts"
import type { WaitingList } from "./WaitingList.ts"

/** What the core answers with. */
export interface CoreParts {
  readonly hub: ChangeHub["Service"]
  readonly settings: SettingsStore["Service"]
  readonly waiting: WaitingList["Service"]
  readonly claude: ClaudeCode["Service"]
  readonly plugins: ReadonlyArray<StartedPlugin>
  readonly configProblem: Text | null
}

/** What the core answers to its own pages. */
export const corePlugin = ({ hub, settings, waiting, claude, plugins, configProblem }: CoreParts) =>
  defineServerPlugin(core, () =>
    core.rpcs.toLayer(
      Effect.gen(function* () {
        // Each read starts a process: one serves every page that asks again. A failed one is tried again when asked.
        const [quotas] = yield* Effect.cachedInvalidateWithTTL(
          Effect.zip(claude.quotas, Clock.currentTimeMillis).pipe(
            Effect.map(([windows, readAt]) => ({ windows, readAt })),
          ),
          (exit) => (Exit.isSuccess(exit) ? "4 minutes" : 0),
        )
        return {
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
          ReadSettings: ({ plugin }) => settings.read(plugin),
          SaveSettings: ({ plugin, values }) => settings.save(plugin, values),
          ListWaiting: () => waiting.all,
          ReadQuotas: () => quotas,
          WatchChanges: () => hub.changes,
        }
      }),
    ),
  )
