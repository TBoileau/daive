import plugins from "virtual:daive/plugins"
import { Failure } from "@daive/sdk/plugin"
import type { WebPlugin } from "@daive/sdk/web"

/** A plugin whose pages could not be loaded. */
export interface FailedPlugin {
  readonly id: string
  readonly failure: Failure
}

/** The web sides of the plugins, and those whose pages could not be loaded. */
export const loadPlugins = async () => {
  const loaded: Array<WebPlugin> = []
  const failed: Array<FailedPlugin> = []
  const results = await Promise.allSettled(plugins.map(({ load }) => load()))
  for (const [index, result] of results.entries()) {
    if (result.status === "fulfilled") loaded.push(result.value.default)
    else failed.push({ id: plugins[index]?.id ?? "", failure: Failure.from(result.reason) })
  }
  return { loaded, failed }
}
