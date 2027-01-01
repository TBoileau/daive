import type { UiContribution } from "@daive/sdk/contracts/ui"
import type { Text } from "@daive/sdk/i18n"
import type { WebPlugin } from "@daive/sdk/web"
import { createContext, use } from "react"
import { badgesAtom, navGroups } from "./navigation.ts"
import { placed } from "./routes.ts"

/** Everything the core and the plugins bring to the interface, put together once. */
export const assemble = (
  core: UiContribution,
  plugins: ReadonlyArray<WebPlugin>,
  idle: ReadonlyArray<WebPlugin> = [],
) => {
  const own = placed("", core)
  const theirs = plugins.map(({ plugin: { id }, contribution }) => placed(`/${id}`, contribution))
  const navigation = [...own.navigation, ...theirs.flatMap((one) => one.navigation)]
  const contributions = [core, ...plugins.map((one) => one.contribution)]
  return {
    routes: [...own.routes, ...theirs.flatMap((one) => one.routes)],
    navigation,
    groups: navGroups(
      own.navigation.filter((entry) => entry.category === undefined),
      navigation.filter((entry) => entry.category !== undefined || !own.navigation.includes(entry)),
    ),
    badges: badgesAtom(navigation),
    overlays: contributions.flatMap((one) => one.overlays ?? []),
    footer: contributions.flatMap((one) => one.footer ?? []),
    backgrounds: contributions.flatMap((one) =>
      one.background === undefined ? [] : [one.background],
    ),
    /** By plugin, the icon of its first entry of the navigation: what it is known by. */
    icons: new Map(
      [...plugins, ...idle].flatMap(({ plugin, contribution: { navigation: [entry] = [] } }) =>
        entry === undefined ? [] : [[plugin.id, entry.icon] as const],
      ),
    ),
    names: new Map<string, Text>(plugins.map(({ plugin }) => [plugin.id, plugin.name])),
    /** By plugin: how it is connected, and whether it has settings. */
    setups: new Map(
      plugins.flatMap(({ plugin, contribution: { setup } }) =>
        setup === undefined ? [] : [[plugin.id, setup] as const],
      ),
    ),
    settings: new Set(
      plugins.flatMap(({ plugin }) => (Object.keys(plugin.settings).length > 0 ? [plugin.id] : [])),
    ),
    catalogs: [core, ...[...plugins, ...idle].map((one) => one.contribution)].flatMap(
      (one) => one.catalogs ?? [],
    ),
  }
}
export type AssembledApp = ReturnType<typeof assemble>

/** What was put together, for the pages of the core that list it. */
export const AppContext = createContext<AssembledApp | null>(null)

export const useApp = () => {
  const app = use(AppContext)
  if (app === null) throw new Error("useApp is called outside the app")
  return app
}
