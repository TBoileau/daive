import { useT } from "@daive/ui/i18n/react"
import { automations } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { sessions } from "../../shared/sessions.ts"
import { work } from "../../shared/work.ts"
import { WorkMessages } from "../../shared/workMessages.ts"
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

/** How conversations with Claude start, and what Dave does alone. */
export const SessionSettingsPage = () => {
  const t = useT(CoreMessages)
  return (
    <SettingsFrame
      title={t("sessions")}
      description={t("sessionSettingsHint")}
      current="/settings/sessions"
    >
      <WithSettings plugin={sessions.id}>
        {(read) => <SettingRows plugin={sessions.id} read={read} />}
      </WithSettings>
    </SettingsFrame>
  )
}

/** Where what runs apart is. */
export const WorkSettingsPage = () => {
  const t = useT(WorkMessages)
  return (
    <SettingsFrame
      title={t("settings")}
      description={t("settingsHint")}
      current="/settings/workspaces"
    >
      <WithSettings plugin={work.id}>
        {(read) => <SettingRows plugin={work.id} read={read} />}
      </WithSettings>
    </SettingsFrame>
  )
}
