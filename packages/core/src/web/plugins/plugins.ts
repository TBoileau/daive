import { connectorHref } from "@daive/sdk/web"
import type { PluginStatus } from "../../shared/core.ts"
import { coreClient } from "../client.ts"

/** The plugins of the project, and its name. */
export const pluginsAtom = coreClient.query("ListPlugins", undefined)

export const turnPluginAtom = coreClient.mutation("TurnPlugin")

/** Where it is set up: a connector apart from the plugins. */
export const pluginHref = ({ id, kind }: Pick<PluginStatus, "id" | "kind">) =>
  kind === "connector" ? connectorHref(id) : `/settings/plugins/${id}`

/** One by id: a config that lists a plugin twice has one entry for both, that says so. */
export const byId = (plugins: ReadonlyArray<PluginStatus>): ReadonlyArray<PluginStatus> =>
  [...new Map(plugins.toReversed().map((plugin) => [plugin.id, plugin])).values()].toReversed()
