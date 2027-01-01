import { useLoadable } from "@daive/sdk/web"
import { HOME_HREF } from "@daive/sdk/work"
import {
  EmptyState,
  GroupLabel,
  PreferenceCard,
  PreferenceRow,
  RadioGroup,
  SavedMark,
  Select,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useAtomValue } from "@effect/atom-react"
import { Blocks } from "lucide-react"
import { useId, useState } from "react"
import { CoreMessages } from "../../shared/messages.ts"
import { byId, pluginsAtom } from "../plugins/plugins.ts"
import { useApp } from "../shell/app.ts"
import { SettingsFrame } from "./SettingsFrame.tsx"
import type { CoreValues } from "./settings.ts"
import { THEMES } from "./theme.ts"
import { useCoreValues } from "./useCoreValues.ts"

/** What is mine in Daive, whatever the project. A choice is saved as it is made. */
export const GeneralPage = () => {
  const t = useT(CoreMessages)
  const text = useText()
  const navigation = useAtomValue(useApp().navigation)
    .flatMap(({ entries }) => entries)
    // A home is a page: a view of one is in the rest of the address.
    .filter(({ href }) => !href.includes("?"))
  const { values, save } = useCoreValues()
  const { value: read } = useLoadable(pluginsAtom)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const ids = { appearance: useId(), opening: useId(), project: useId() }
  const choose = async (chosen: Partial<CoreValues>) => {
    if (await save(chosen)) setSavedAt(Date.now())
  }
  const listed = byId(read?.plugins ?? [])
  return (
    <SettingsFrame
      title={t("general")}
      description={t("settingsHint")}
      current="/settings"
      actions={<SavedMark at={savedAt} label={t("settingsSaved")} />}
    >
      <div className="flex flex-col gap-2">
        <GroupLabel id={ids.appearance}>{t("appearance")}</GroupLabel>
        <RadioGroup
          variant="cards"
          columns={3}
          aria-labelledby={ids.appearance}
          value={values?.theme ?? "system"}
          onChange={(theme) => choose({ theme })}
          options={THEMES.map(({ value, label, icon }) => ({
            ...{ value, icon },
            label: t(label),
            description: t(`${label}Hint`),
          }))}
        />
      </div>
      <div className="flex flex-col gap-2">
        <GroupLabel id={ids.opening}>{t("opening")}</GroupLabel>
        <PreferenceCard aria-labelledby={ids.opening}>
          <PreferenceRow
            title={t("homeView")}
            description={t("homeViewHint")}
            control={
              <Select
                aria-label={t("homeView")}
                className="w-52"
                value={
                  navigation.some(({ href }) => href === values?.home)
                    ? (values?.home ?? HOME_HREF)
                    : HOME_HREF
                }
                onChange={(home) => choose({ home })}
                options={navigation.map(({ href, label, icon }) => ({
                  ...{ value: href, label: text(label), icon },
                }))}
              />
            }
          />
        </PreferenceCard>
      </div>
      {read === undefined ? null : listed.length > 0 ? (
        <div className="flex flex-col gap-2">
          <GroupLabel id={ids.project}>{t("thisProject")}</GroupLabel>
          <PreferenceCard aria-labelledby={ids.project}>
            <PreferenceRow title={read.project} description={t("thisProjectHint")} />
            {(["plugin", "connector"] as const).map((kind) => {
              const some = listed.filter((one) => one.kind === kind)
              const on = some.filter((one) => one.on).length
              return (
                <PreferenceRow
                  key={kind}
                  title={t(kind === "plugin" ? "plugins" : "connectors")}
                  control={
                    <span className="text-body text-secondary tabular-nums">
                      {t("countPlugins", { on, all: some.length })}
                    </span>
                  }
                />
              )
            })}
          </PreferenceCard>
        </div>
      ) : read.configProblem !== null ? null : (
        <EmptyState
          framed
          size="section"
          icon={Blocks}
          title={t("noPlugin")}
          description={t("noPluginHint")}
        />
      )}
    </SettingsFrame>
  )
}
