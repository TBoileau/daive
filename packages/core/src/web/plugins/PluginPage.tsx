import type { PageProps } from "@daive/sdk/contracts/ui"
import { useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  EmptyState,
  ListSkeleton,
  Page,
  PageHeader,
  PageNotFound,
  Section,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { SlidersHorizontal } from "lucide-react"
import { CoreMessages } from "../../shared/messages.ts"
import { SettingsForm } from "../settings/SettingsForm.tsx"
import { useApp } from "../shell/app.ts"
import { PluginBadge, pluginsAtom } from "./PluginsPage.tsx"

/** A plugin: whether it runs, how it is connected, what may be chosen. */
export const PluginPage = ({ params }: PageProps) => {
  const t = useT(CoreMessages)
  const text = useText()
  const { setups, settings } = useApp()
  const { state, retry } = useLoadable(pluginsAtom)
  const id = params.id ?? ""
  const Setup = setups.get(id)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("pluginsUnreadable")}
      onRetry={retry}
    >
      {({ plugins }) => {
        const plugin = plugins.find((one) => one.id === id)
        if (plugin === undefined) {
          return (
            <PageNotFound
              title={t("pageNotFound")}
              description={t("pluginUnknown")}
              back={{ label: t("plugins"), href: "/plugins" }}
            />
          )
        }
        const name = text(plugin.name)
        return (
          <Page
            header={
              <PageHeader
                size="detail"
                breadcrumb={[{ label: t("plugins"), href: "/plugins" }]}
                title={name}
                documentTitle={name}
                description={text(plugin.description)}
                status={<PluginBadge plugin={plugin} />}
              />
            }
          >
            <div className="flex max-w-3xl flex-col gap-8">
              {plugin.problem === null ? null : (
                <Banner tone="danger">{text(plugin.problem)}</Banner>
              )}
              {Setup === undefined ? null : <Setup />}
              {settings.has(id) ? (
                <Section title={t("settings")}>
                  <SettingsForm plugin={id} />
                </Section>
              ) : Setup === undefined && plugin.problem === null ? (
                <EmptyState
                  size="section"
                  icon={SlidersHorizontal}
                  title={t("pluginNoSetting")}
                  description={t("pluginNoSettingHint")}
                />
              ) : null}
            </div>
          </Page>
        )
      }}
    </AsyncContent>
  )
}
