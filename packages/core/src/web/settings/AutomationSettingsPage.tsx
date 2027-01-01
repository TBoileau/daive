import { useT } from "@daive/ui/i18n/react"
import { automations } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { SettingRows, WithSettings } from "./SettingRows.tsx"
import { SettingsFrame } from "./SettingsFrame.tsx"

/** How agents and scripts run; what they may do is the page of the permissions. */
export const AutomationSettingsPage = () => {
  const t = useT(AutomationsMessages)
  return (
    <SettingsFrame
      title={t("runSettings")}
      description={t("runSettingsHint")}
      current="/settings/automations"
    >
      <WithSettings plugin={automations.id}>
        {(read) => (
          <SettingRows
            plugin={automations.id}
            read={read}
            shown={({ group }) => group !== undefined}
          />
        )}
      </WithSettings>
    </SettingsFrame>
  )
}
