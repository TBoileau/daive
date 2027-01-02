import { SourceIcons, TemplateComponents, type WebPlugin } from "@daive/sdk/web"
import { componentsCatalogs, Toaster, TooltipProvider, toast } from "@daive/ui"
import { CatalogRegistry } from "@daive/ui/i18n"
import { I18nProvider, useT } from "@daive/ui/i18n/react"
import { useEffect, useState } from "react"
import { CoreMessages } from "../shared/messages.ts"
import { automationsWeb } from "./automations/index.tsx"
import { coreContribution, workWeb } from "./contribution.ts"
import type { FailedPlugin } from "./plugins/loadPlugins.ts"
import { sessionsWeb } from "./sessions/index.tsx"
import { AppContext, assemble } from "./shell/app.ts"
import { Shell } from "./shell/Shell.tsx"
import { spacesWeb } from "./spaces/index.tsx"
import { coreWeb } from "./templates/coreTemplates.tsx"

/** The app, with the plugins of the project. */
export const App = ({
  plugins,
  idle = [],
  failed = [],
}: {
  readonly plugins: ReadonlyArray<WebPlugin>
  /** Those that do not run: only known by their name. */
  readonly idle?: ReadonlyArray<WebPlugin>
  readonly failed?: ReadonlyArray<FailedPlugin>
}) => {
  const [{ app, registry }] = useState(() => {
    const app = assemble(
      coreContribution,
      [coreWeb, workWeb, sessionsWeb, spacesWeb, automationsWeb, ...plugins],
      idle,
    )
    const registry = new CatalogRegistry()
    for (const catalog of new Set([...componentsCatalogs, ...app.catalogs]))
      registry.register(catalog)
    return { app, registry }
  })
  return (
    <I18nProvider language="en" registry={registry}>
      <TooltipProvider>
        <AppContext value={app}>
          <SourceIcons value={app.icons}>
            <TemplateComponents value={app.templates}>
              <Shell />
            </TemplateComponents>
          </SourceIcons>
        </AppContext>
        <FailedPlugins failed={failed} />
        <Toaster />
      </TooltipProvider>
    </I18nProvider>
  )
}

/** Says which plugins have no page because their code could not be loaded. */
const FailedPlugins = ({ failed }: { readonly failed: ReadonlyArray<FailedPlugin> }) => {
  const t = useT(CoreMessages)
  useEffect(() => {
    for (const { id, failure } of failed) {
      const title = t("pluginPageFailed", { plugin: id, reason: failure.reason })
      toast({ key: `plugin-${id}`, tone: "danger", title })
    }
  }, [failed, t])
  return null
}
