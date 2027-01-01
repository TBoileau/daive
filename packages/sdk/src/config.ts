import type { PluginEntry } from "./plugin/index.ts"

/** The `daive.config.ts` of a project (`@daive/sdk/config`): what it uses of Daive. */
export interface DaiveConfig {
  /** What it works with: issues, pull requests. */
  readonly plugins?: ReadonlyArray<PluginEntry>
  /** The services these come from: Linear, GitHub. */
  readonly connectors?: ReadonlyArray<PluginEntry>
}

/** Types what `daive.config.ts` exports by default. */
export const defineConfig = (config: DaiveConfig): DaiveConfig => config
