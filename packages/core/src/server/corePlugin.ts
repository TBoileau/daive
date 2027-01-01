import type { Text } from "@daive/sdk/i18n"
import { defineServerPlugin } from "@daive/sdk/server"
import { Clock, Effect, Exit } from "effect"
import { core } from "../shared/core.ts"
import type { ChangeHub } from "./ChangeHub.ts"
import type { ClaudeCode } from "./claude/ClaudeCode.ts"
import type { ClaudeSettings } from "./claude/ClaudeSettings.ts"
import type { PluginHost } from "./Plugins.ts"
import type { SettingsStore } from "./settings/SettingsStore.ts"
import type { WaitingList } from "./WaitingList.ts"

/** What the core answers with. */
export interface CoreParts {
  readonly hub: ChangeHub["Service"]
  readonly settings: SettingsStore["Service"]
  readonly waiting: WaitingList["Service"]
  readonly claude: ClaudeCode["Service"]
  readonly claudeSettings: ClaudeSettings["Service"]
  /** The name of the project, its folder's. */
  readonly project: string
  readonly plugins: PluginHost
  readonly configProblem: Text | null
}

/** What the core answers to its own pages. */
export const corePlugin = (parts: CoreParts) => {
  const { hub, settings, waiting, claude, claudeSettings, plugins } = parts
  return defineServerPlugin(core, () =>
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
              project: parts.project,
              configProblem: parts.configProblem,
              plugins: plugins.all().map(({ entry: { plugin }, on, problem }) => ({
                id: plugin.id,
                // A config written by hand may not say it.
                kind: plugin.kind ?? "plugin",
                name: plugin.name,
                description: plugin.description,
                on,
                problem,
              })),
            }),
          TurnPlugin: ({ plugin, on }) => plugins.turn(plugin, on),
          ReadClaudeSettings: () => claudeSettings.read,
          SaveClaudeSettings: (save) =>
            claudeSettings.save(save).pipe(Effect.andThen(hub.publish("core"))),
          ReadSettings: ({ plugin }) => settings.read(plugin),
          SaveSettings: ({ plugin, values }) => settings.save(plugin, values),
          SaveSecret: ({ plugin, name, value }) => settings.saveSecret(plugin, name, value),
          ListWaiting: () => waiting.all,
          ReadQuotas: () => quotas,
          WatchChanges: () => hub.changes,
        }
      }),
    ),
  )
}
