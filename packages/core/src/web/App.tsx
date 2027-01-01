import { componentsCatalogs, TooltipProvider } from "@daive/ui"
import { CatalogRegistry } from "@daive/ui/i18n"
import { I18nProvider } from "@daive/ui/i18n/react"
import { CoreMessages } from "./messages.ts"
import { Shell } from "./Shell.tsx"

const registry = new CatalogRegistry()
for (const catalog of [...componentsCatalogs, CoreMessages]) registry.register(catalog)

/** The app at `path`. Links are plain ones: each page is a load. */
export const App = ({ path }: { readonly path: string }) => (
  <I18nProvider language="en" registry={registry}>
    <TooltipProvider>
      <Shell path={path} />
    </TooltipProvider>
  </I18nProvider>
)
