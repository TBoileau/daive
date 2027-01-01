import type { UiContribution } from "../contracts/ui/index.ts"
import type { AnyPlugin } from "../plugin/index.ts"

/** The web side of a plugin, as the shell mounts it. */
export interface WebPlugin {
  readonly plugin: AnyPlugin
  readonly contribution: UiContribution
}

/** The web side of a plugin. The addresses it declares are under its own: `/` is `/issues`. */
export const defineWebPlugin = (plugin: AnyPlugin, contribution: UiContribution): WebPlugin => ({
  plugin,
  contribution,
})
