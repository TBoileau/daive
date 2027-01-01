import { useRun } from "@daive/sdk/web"
import {
  Card,
  Page,
  PageHeader,
  PreferenceCard,
  PreferenceRow,
  SavedMark,
  Section,
  SegmentedControl,
  Select,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useAtomValue } from "@effect/atom-react"
import { Monitor, Moon, Sun } from "lucide-react"
import { useState } from "react"
import { core } from "../../shared/core.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { QuotaMeters } from "../quotas/QuotaMeters.tsx"
import { useApp } from "../shell/app.ts"
import { type CoreValues, coreValuesAtom, saveSettingsAtom } from "./settings.ts"

const THEMES = [
  { value: "system", label: "themeSystem", icon: Monitor },
  { value: "light", label: "themeLight", icon: Sun },
  { value: "dark", label: "themeDark", icon: Moon },
] as const

/** What is mine in Daive, whatever the project. A choice is saved as it is made. */
export const SettingsPage = () => {
  const t = useT(CoreMessages)
  const text = useText()
  const { navigation } = useApp()
  const values = useAtomValue(coreValuesAtom)
  const save = useRun(saveSettingsAtom)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const choose = async (chosen: Partial<CoreValues>) => {
    const saved = await save.run({ payload: { plugin: core.id, values: chosen } })
    if (saved !== null) setSavedAt(Date.now())
  }
  return (
    <Page
      header={
        <PageHeader
          title={t("settings")}
          documentTitle={t("settings")}
          description={t("settingsHint")}
          actions={<SavedMark at={savedAt} label={t("settingsSaved")} />}
        />
      }
    >
      <div className="flex max-w-3xl flex-col gap-8">
        <Section title={t("appearance")}>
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
        </Section>
        <Section title={t("quotas")} description={t("quotasHint")}>
          <Card>
            <QuotaMeters />
          </Card>
        </Section>
      </div>
    </Page>
  )
}
