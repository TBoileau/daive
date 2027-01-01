import { createContext, use } from "react"
import type { IconComponent } from "../contracts/ui/index.ts"

/** The icon of each source, by its id: that of the connector, or of the plugin, that it is. */
export const SourceIcons = createContext<ReadonlyMap<string, IconComponent>>(new Map())

/** Where something comes from, before its key; nothing when its source has no icon. */
export const SourceMark = ({ source }: { readonly source: string }) => {
  const Icon = use(SourceIcons).get(source)
  return Icon === undefined ? null : <Icon aria-hidden className="size-3.5 shrink-0" />
}
