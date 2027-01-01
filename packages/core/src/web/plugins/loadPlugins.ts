import plugins from "virtual:daive/plugins"
import { Failure } from "@daive/sdk/plugin"
import type { WebPlugin } from "@daive/sdk/web"

/** A plugin whose pages could not be loaded. */
export interface FailedPlugin {
  readonly id: string
  readonly failure: Failure
}

/**
 * The web sides of the plugins that run, those of the others, for their words alone, and the ones
 * that run without a page because it could not be loaded.
 */
export const loadPlugins = async () => {
  const loaded: Array<WebPlugin> = []
  const idle: Array<WebPlugin> = []
  const failed: Array<FailedPlugin> = []
  const results = await Promise.allSettled(plugins.map(({ load }) => load()))
  for (const [index, result] of results.entries()) {
    const { id = "", runs = false } = plugins[index] ?? {}
    if (result.status === "fulfilled") (runs ? loaded : idle).push(result.value.default)
    else if (runs) failed.push({ id, failure: Failure.from(result.reason) })
  }
  return { loaded, idle, failed }
}
