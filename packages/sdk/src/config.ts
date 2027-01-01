import type { PluginEntry } from "./plugin/index.ts"

/** The `daive.config.ts` of a project (`@daive/sdk/config`): what it uses of Daive. */
export interface DaiveConfig {
  readonly plugins?: ReadonlyArray<PluginEntry>
}

/** Types what `daive.config.ts` exports by default. */
export const defineConfig = (config: DaiveConfig): DaiveConfig => config
