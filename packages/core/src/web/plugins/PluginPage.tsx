import type { PageProps } from "@daive/sdk/contracts/ui"
import type { Setting } from "@daive/sdk/plugin"
import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  ListSkeleton,
  PageNotFound,
  PreferenceCard,
  PreferenceRow,
  Section,
  Switch,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Plug, Puzzle } from "lucide-react"
import { useState } from "react"
import type { PluginStatus } from "../../shared/core.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { SettingRows, WithSettings } from "../settings/SettingRows.tsx"
import { SettingsFrame } from "../settings/SettingsFrame.tsx"
import { useApp } from "../shell/app.ts"
import { pluginHref, pluginsAtom, turnPluginAtom } from "./plugins.ts"

/** A plugin in Settings: whether it is on, how it is connected, what may be chosen. */
export const PluginPage = ({ params }: PageProps) => {
  const t = useT(CoreMessages)
  const text = useText()
  const { icons } = useApp()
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
        const Icon = icons.get(id) ?? (plugin.kind === "connector" ? Plug : Puzzle)
        return (
          <SettingsFrame
            leading={
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-default bg-raised text-primary shadow-xs">
                <Icon aria-hidden className="size-5" />
              </span>
            }
            title={text(plugin.name)}
            description={text(plugin.description)}
            current={pluginHref(plugin)}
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
  const { setups } = useApp()
  const Setup = setups.get(id)
  return (
    <WithSettings plugin={id}>
      {(read) => {
        const shared = { plugin: id, read }
        const isOption = ({ connects }: Setting) => connects !== true
        return (
          <div className="flex flex-col gap-8">
            {Setup === undefined ? null : (
              <Setup
                values={read.values}
                app={<SettingRows {...shared} shown={(setting) => !isOption(setting)} />}
              />
            )}
            {Object.values(read.settings).some(isOption) ? (
              <Section title={t("pluginOptions")}>
                <SettingRows {...shared} shown={isOption} />
              </Section>
            ) : null}
          </div>
        )
      }}
    </WithSettings>
  )
}
