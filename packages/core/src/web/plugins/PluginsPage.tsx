import { useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
  StatusBadge,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Blocks, CircleCheck, CircleX } from "lucide-react"
import type { PluginStatus } from "../../shared/core.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { coreClient } from "../client.ts"

export const pluginsAtom = coreClient.query("ListPlugins", undefined)

/** What the project adds to Daive, and what of it does not run. */
export const PluginsPage = () => {
  const t = useT(CoreMessages)
  const text = useText()
  const { state, retry } = useLoadable(pluginsAtom)
  return (
    <Page
      header={
        <PageHeader
          title={t("plugins")}
          documentTitle={t("plugins")}
          description={t("pluginsHint")}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("pluginsUnreadable")}
        onRetry={retry}
      >
        {({ plugins, configProblem }) => (
          <>
            {configProblem === null ? null : (
              <Banner tone="danger">{t("configUnreadable", { reason: configProblem })}</Banner>
            )}
            {plugins.length === 0 ? (
              <EmptyState
                icon={Blocks}
                title={t("noPlugin")}
                description={t("noPluginHint")}
                titleAs="h2"
              />
            ) : (
              <List
                aria-label={t("plugins")}
                items={plugins}
                getKey={(plugin) => plugin.id}
                renderRow={(plugin) => (
                  <Row
                    href={`/plugins/${plugin.id}`}
                    title={text(plugin.name)}
                    meta={text(plugin.problem ?? plugin.description)}
                    trailing={<PluginBadge plugin={plugin} />}
                  />
                )}
              />
            )}
          </>
        )}
      </AsyncContent>
    </Page>
  )
}

/** Whether a plugin runs. */
export const PluginBadge = ({ plugin }: { readonly plugin: PluginStatus }) => {
  const t = useT(CoreMessages)
  return plugin.problem === null ? (
    <StatusBadge tone="success" icon={CircleCheck} label={t("pluginRuns")} />
  ) : (
    <StatusBadge tone="danger" icon={CircleX} label={t("pluginFailed")} />
  )
}
