import type { AnyCatalog } from "@daive/ui/i18n"
import type { ComponentType } from "react"
import type { NavigationEntry, NavigationSection } from "./navigation.ts"
import type { PageContract } from "./pages.ts"
import type { PaletteProvider } from "./palette.ts"
import type { ShortcutSpec } from "./shortcuts.ts"

/**
 * What anything brings to the interface, whoever it is (the core, a domain plugin, a connector):
 * everything is optional. What speaks of sessions, runs or targets is not here: it comes with the
 * contracts of those notions.
 */
export interface UiContribution {
  /** The words of what it declares here. */
  readonly catalogs?: ReadonlyArray<AnyCatalog>
  readonly pages?: ReadonlyArray<PageContract>
  readonly navigation?: ReadonlyArray<NavigationEntry>
  readonly navigationSections?: ReadonlyArray<NavigationSection>
  readonly palette?: ReadonlyArray<PaletteProvider>
  readonly shortcuts?: ReadonlyArray<ShortcutSpec>
  /** In the settings of the plugin, above its options: how it is connected. */
  readonly setup?: ComponentType
  /** Mounted once over every page, each in its own boundary; renders nothing until needed. */
  readonly overlays?: ReadonlyArray<ComponentType>
  /** Small controls in the bar under the page. */
  readonly footer?: ReadonlyArray<ComponentType>
  /** Mounted once by the shell, whichever page is shown: it draws nothing. */
  readonly background?: ComponentType
}
