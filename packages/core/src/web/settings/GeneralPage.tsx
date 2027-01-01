import { useLoadable } from "@daive/sdk/web"
import {
  EmptyState,
  PreferenceCard,
  PreferenceRow,
  SavedMark,
  SegmentedControl,
  Select,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Blocks } from "lucide-react"
import { useState } from "react"
import { CoreMessages } from "../../shared/messages.ts"
import { pluginsAtom } from "../plugins/plugins.ts"
import { useApp } from "../shell/app.ts"
import { SettingsFrame } from "./SettingsFrame.tsx"
import type { CoreValues } from "./settings.ts"
import { THEMES } from "./theme.ts"
import { useCoreValues } from "./useCoreValues.ts"

/** What is mine in Daive, whatever the project. A choice is saved as it is made. */
export const GeneralPage = () => {
  const t = useT(CoreMessages)
  const text = useText()
  const { navigation } = useApp()
  const { values, save } = useCoreValues()
  const { value: read } = useLoadable(pluginsAtom)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const choose = async (chosen: Partial<CoreValues>) => {
    if (await save(chosen)) setSavedAt(Date.now())
  }
  return (
    <SettingsFrame
      title={t("general")}
      description={t("settingsHint")}
      current="/settings"
      actions={<SavedMark at={savedAt} label={t("settingsSaved")} />}
    >
      <PreferenceCard>
        <PreferenceRow
          title={t("theme")}
          description={t("themeHint")}
          control={
            <SegmentedControl
              aria-label={t("theme")}
              value={values?.theme ?? "system"}
              onChange={(theme) => choose({ theme })}
              options={THEMES.map((theme) => ({ ...theme, label: t(theme.label) }))}
            />
          }
        />
        <PreferenceRow
          title={t("homeView")}
          description={t("homeViewHint")}
          control={
            <Select
              aria-label={t("homeView")}
              className="w-52"
              value={values?.home ?? "/"}
              onChange={(home) => choose({ home })}
              options={navigation.map(({ href, label, icon }) =>
                href === "/"
                  ? { value: href, label: t("homeWaiting"), icon }
                  : { value: href, label: text(label), icon },
              )}
            />
          }
        />
      </PreferenceCard>
      {read === undefined || read.configProblem !== null || read.plugins.length > 0 ? null : (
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
