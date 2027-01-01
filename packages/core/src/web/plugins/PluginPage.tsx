import type { PageProps } from "@daive/sdk/contracts/ui"
import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  Card,
  ListSkeleton,
  PageNotFound,
  PreferenceCard,
  PreferenceRow,
  Section,
  Switch,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useState } from "react"
import type { PluginStatus } from "../../shared/core.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { SettingsForm } from "../settings/SettingsForm.tsx"
import { SettingsFrame } from "../settings/SettingsFrame.tsx"
import { useApp } from "../shell/app.ts"
import { pluginHref, pluginsAtom, turnPluginAtom } from "./plugins.ts"

/** A plugin in Settings: whether it is on, how it is connected, what may be chosen. */
export const PluginPage = ({ params }: PageProps) => {
  const t = useT(CoreMessages)
  const text = useText()
  const { state, retry } = useLoadable(pluginsAtom)
  const id = params.id ?? ""
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("pluginsUnreadable")}
      onRetry={retry}
    >
      {({ plugins }) => {
        // One listed twice has an entry for each.
        const listed = plugins.filter((one) => one.id === id)
        const [plugin] = listed
        if (plugin === undefined) {
          return (
            <PageNotFound
              title={t("pageNotFound")}
              description={t("pluginUnknown")}
              back={{ label: t("settings"), href: "/settings" }}
            />
          )
        }
        return (
          <SettingsFrame
            title={text(plugin.name)}
            description={text(plugin.description)}
            current={pluginHref(id)}
          >
            <PluginSwitch plugin={plugin} />
            {listed.map(({ problem }, index) =>
              problem === null ? null : (
                <Banner key={index} tone="danger">
                  {text(problem)}
                </Banner>
              ),
            )}
            {plugin.on ? <PluginOptions id={id} /> : null}
          </SettingsFrame>
        )
      }}
    </AsyncContent>
  )
}

const PluginSwitch = ({ plugin: { id, name, on } }: { readonly plugin: PluginStatus }) => {
  const t = useT(CoreMessages)
  const text = useText()
  const turn = useRun(turnPluginAtom)
  const [leaving, setLeaving] = useState(false)
  return (
    <PreferenceCard>
      <PreferenceRow
        title={t(on ? "pluginOn" : "pluginNotOn")}
        description={t(on ? "pluginOnHint" : "pluginOffHint")}
        control={
          <Switch
            label={t("pluginUse", { plugin: text(name) })}
            labelHidden
            checked={on}
            pending={turn.pending || leaving}
            onChange={async (next) => {
              if ((await turn.run({ payload: { plugin: id, on: next } })) === null) return
              // Its pages and its words come with the page, when it loads.
              setLeaving(true)
              location.reload()
            }}
          />
        }
      />
    </PreferenceCard>
  )
}

const PluginOptions = ({ id }: { readonly id: string }) => {
  const t = useT(CoreMessages)
  const { setups, settings } = useApp()
  const Setup = setups.get(id)
  return (
    <>
      {Setup === undefined ? null : <Setup />}
      {settings.has(id) ? (
        <Section title={t("pluginOptions")}>
          <Card>
            <SettingsForm plugin={id} />
          </Card>
        </Section>
      ) : null}
    </>
  )
}
