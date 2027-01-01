import { Card } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { CoreMessages } from "../../shared/messages.ts"
import { SettingsFrame } from "../settings/SettingsFrame.tsx"
import { QuotaMeters } from "./QuotaMeters.tsx"

/** How much of my Claude plan is used. */
export const LimitsPage = () => {
  const t = useT(CoreMessages)
  return (
    <SettingsFrame title={t("quotas")} description={t("quotasHint")} current="/settings/limits">
      <Card>
        <QuotaMeters />
      </Card>
    </SettingsFrame>
  )
}
